-- NagarWatch migration 14: administrator role management.
-- Role changes stay server-side. The browser only calls these RPCs; it never
-- writes public.profiles.role directly.

-- ---------------------------------------------------------------------------
-- admin_set_user_role: promote or demote an account by email.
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
  v_admin_count integer;
begin
  if v_caller is null or not public.is_admin() then
    perform public.app_error('FORBIDDEN', 'Administrator access is required.');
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

  if v_old_role = p_target_role then
    return jsonb_build_object('email', v_email, 'role', v_old_role, 'changed', false);
  end if;

  if v_target = v_caller then
    perform public.app_error('SELF_DEMOTE', 'You cannot change your own role. Ask another administrator.');
  end if;

  if v_old_role = 'admin' and p_target_role = 'citizen' then
    select count(*)::integer into v_admin_count
    from public.profiles
    where role = 'admin' and suspended_at is null;

    if v_admin_count <= 1 then
      perform public.app_error('LAST_ADMIN', 'At least one active administrator must remain.');
    end if;
  end if;

  update public.profiles
  set role = p_target_role
  where id = v_target;

  return jsonb_build_object('email', v_email, 'role', p_target_role, 'changed', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_list_user_roles: admins only, for the Access control panel.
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
        'suspended', p.suspended_at is not null
      )
      order by lower(u.email)
    ),
    '[]'::jsonb
  )
  into v_items
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.role = 'admin';

  return v_items;
end;
$$;

-- RPC privileges -------------------------------------------------------------
revoke all on function public.admin_set_user_role(text, text) from public, anon;
revoke all on function public.admin_list_user_roles() from public, anon;

grant execute on function public.admin_set_user_role(text, text) to authenticated;
grant execute on function public.admin_list_user_roles() to authenticated;
