-- NagarWatch migration 01: profiles.
-- One profile row per authenticated user. Role is 'citizen' by default and
-- can only be changed from the Supabase SQL editor / a trusted server context.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 60),
  role text not null default 'citizen' check (role in ('citizen', 'admin')),
  suspended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.profiles is
  'Public profile for each auth.users row. role is never writable by clients.';

-- Helpers -------------------------------------------------------------------

-- Security definer so RLS policies can call it without recursing into the
-- profiles policies. A suspended admin is not treated as an admin.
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
      and p.role = 'admin'
      and p.suspended_at is null
  );
$$;

-- Raises a structured, stable application error. The message body is JSON so
-- clients can parse { code, message, retry_after, current_version }.
create or replace function public.app_error(
  p_code text,
  p_message text,
  p_retry_after integer default null,
  p_current_version integer default null
)
returns void
language plpgsql
as $$
begin
  raise exception '%', jsonb_build_object(
    'code', p_code,
    'message', p_message,
    'retry_after', p_retry_after,
    'current_version', p_current_version
  )::text;
end;
$$;

-- keep updated_at current
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Provision a profile whenever a user is created (Supabase Auth signup).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(
      nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'New user'
    ), 60)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Defense in depth: even if column grants were widened by mistake, block
-- clients (non-admin, JWT-authenticated requests) from changing role or
-- suspension state. Trusted server-side contexts have auth.uid() = null and
-- are unaffected.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null
     and not public.is_admin()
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

create trigger profiles_protect_role
  before update on public.profiles
  for each row execute function public.protect_profile_role();

-- Privileges and RLS ----------------------------------------------------------
-- Clients may read their own profile and update their display name only.
alter table public.profiles enable row level security;

revoke all privileges on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

create policy profiles_select_own
  on public.profiles for select to authenticated
  using (id = auth.uid());

create policy profiles_select_all_admin
  on public.profiles for select to authenticated
  using (public.is_admin());

create policy profiles_update_own_display_name
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());
