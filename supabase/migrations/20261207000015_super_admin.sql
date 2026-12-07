-- NagarWatch migration 15: super administrator hierarchy.
--
-- Vulnerability fixed: admin_set_user_role (migration 14) authorized any
-- admin to change ANY account's role, so an ordinary administrator could
-- demote the owner or promote arbitrary users. The role hierarchy had no
-- owner tier.
--
-- This migration is additive and non-destructive: no rows are modified or
-- deleted. Existing admins keep working; the owner gains authority by being
-- provisioned as 'super_admin' (documented one-time bootstrap in SECURITY.md).
--
-- Role model:
--   citizen     - submits and tracks own reports
--   admin       - operational report management only
--   super_admin - everything admin can do, plus role management
-- Ordinary admins cannot promote, demote, remove or modify any account's
-- role (including their own). Role changes happen only through
-- admin_set_user_role, which requires a super admin and writes an audit row.

-- ---------------------------------------------------------------------------
-- 1. Widen the profiles.role domain to include 'super_admin'.
--    Rebuild the check constraint in place; existing rows remain valid.
-- ---------------------------------------------------------------------------
do $$
declare
  v_constraint text;
begin
  select conname into v_constraint
  from pg_constraint
  where conrelid = 'public.profiles'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%role%'
  limit 1;

  if v_constraint is not null then
    execute format('alter table public.profiles drop constraint %I', v_constraint);
  end if;

  alter table public.profiles
    add constraint profiles_role_check
    check (role in ('citizen', 'admin', 'super_admin'));
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Helpers. is_admin() now includes super admins; suspended accounts of
--    either tier do not count.
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role in ('admin', 'super_admin')
      and p.suspended_at is null
  );
$$;

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role = 'super_admin'
      and p.suspended_at is null
  );
$$;

-- ---------------------------------------------------------------------------
-- 3. Tighten the profile-role write protection. The previous version exempted
--    ANY admin from the block, which contradicted its own comment; now only
--    super admins may pass, and only for legitimate server-side flows.
--    (Column grants already limit clients to display_name; this is the
--    second layer.)
-- ---------------------------------------------------------------------------
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and not public.is_super_admin()
     and (new.role is distinct from old.role or new.suspended_at is distinct from old.suspended_at)
  then
    perform public.app_error(
      'FORBIDDEN',
      'Your account role cannot be changed here.'
    );
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Audit log for role changes. No grants and no RLS policies: clients
--    cannot read or write it; only SECURITY DEFINER functions touch it.
-- ---------------------------------------------------------------------------
create table if not exists public.role_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  target_id uuid not null,
  old_role text not null,
  new_role text not null,
  created_at timestamptz not null default now()
);

alter table public.role_audit enable row level security;

revoke all privileges on public.role_audit from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Role management. Only a super admin may change roles. Super admin
--    accounts themselves cannot be modified through this RPC (bootstrap and
--    super-admin management stay in protected SQL-owner territory).
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_user_role(
  p_email text,
  p_target_role text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller uuid := auth.uid();
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_target uuid;
  v_old_role text;
  v_active_authority integer;
begin
  -- Authorization: the caller must be an active super administrator. Client
  -- claims are irrelevant; this reads the caller's own profile row.
  if v_caller is null or not public.is_super_admin() then
    perform public.app_error('FORBIDDEN', 'Super administrator access is required.');
  end if;

  if p_target_role not in ('citizen', 'admin') then
    perform public.app_error('INVALID_ROLE', 'Role must be citizen or admin.');
  end if;

  if v_email = '' then
    perform public.app_error('INVALID_EMAIL', 'Enter an email address.');
  end if;

  select id into v_target
  from auth.users
  where lower(email) = v_email;

  if v_target is null then
    perform public.app_error('USER_NOT_FOUND', 'No account exists for that email address.');
  end if;

  select role into v_old_role
  from public.profiles
  where id = v_target;

  if v_old_role is null then
    perform public.app_error('USER_NOT_FOUND', 'That account has no profile.');
  end if;

  -- Super admin accounts are immutable through this RPC in both directions:
  -- they cannot be demoted here, and 'super_admin' is not an assignable
  -- target role. Provisioning and revoking super admins is a documented
--   one-time SQL-owner procedure (SECURITY.md).
  if v_old_role = 'super_admin' then
    perform public.app_error('PROTECTED_ACCOUNT', 'Super administrator accounts cannot be changed here.');
  end if;

  if v_target = v_caller then
    perform public.app_error('SELF_ROLE_CHANGE', 'You cannot change your own role.');
  end if;

  if v_old_role = p_target_role then
    return jsonb_build_object('email', v_email, 'role', v_old_role, 'changed', false);
  end if;

  -- Availability guard: demoting an administrator must leave at least one
  -- active super admin (the caller) OR at least two active admin-tier
  -- accounts, so report management never strands.
  if v_old_role = 'admin' and p_target_role = 'citizen' then
    select count(*)::integer into v_active_authority
    from public.profiles
    where role in ('admin', 'super_admin')
      and suspended_at is null
      and id <> v_target;

    if v_active_authority < 1 then
      perform public.app_error('LAST_ADMIN', 'At least one active administrator must remain.');
    end if;
  end if;

  update public.profiles
  set role = p_target_role
  where id = v_target;

  insert into public.role_audit (actor_id, target_id, old_role, new_role)
  values (v_caller, v_target, v_old_role, p_target_role);

  return jsonb_build_object('email', v_email, 'role', p_target_role, 'changed', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. Admin roster for the Access control panel. Admins and super admins can
--    view it; the payload now includes the role so the UI can render the
--    hierarchy.
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_user_roles()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_items jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    perform public.app_error('FORBIDDEN', 'Administrator access is required.');
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'email', u.email,
        'display_name', p.display_name,
        'role', p.role,
        'suspended', p.suspended_at is not null
      )
      order by case p.role when 'super_admin' then 0 else 1 end, lower(u.email)
    ),
    '[]'::jsonb
  )
  into v_items
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.role in ('admin', 'super_admin');

  return v_items;
end;
$$;

-- RPC privileges -------------------------------------------------------------
revoke all on function public.admin_set_user_role(text, text) from public, anon;
revoke all on function public.admin_list_user_roles() from public, anon;

grant execute on function public.admin_set_user_role(text, text) to authenticated;
grant execute on function public.admin_list_user_roles() to authenticated;
