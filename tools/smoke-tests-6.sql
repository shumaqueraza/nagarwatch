-- NagarWatch database smoke tests (part 6): hierarchy hardening edges.
-- Context from part 5: admin@example.com (33333333…) is super admin,
-- vikram@example.com (22222222…) is an ordinary admin, asha@example.com
-- (11111111…) is a citizen.

-- ==========================================================================
-- Signup never grants authority, even when the client sends it as metadata.
-- ==========================================================================
-- @@
reset role;
reset request.jwt.claim.sub;

insert into auth.users (id, email, raw_user_meta_data)
values (
  '44444444-4444-4444-4444-444444444444',
  'privilege-escalation@example.com',
  '{"display_name":"Injector","role":"super_admin","app_role":"admin"}'
);
commit;

-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '44444444-4444-4444-4444-444444444444';

select smoke.assert(
  (select role from public.profiles where id = '44444444-4444-4444-4444-444444444444') = 'citizen',
  'signup metadata cannot grant a privileged role'
);

-- Direct table writes are blocked twice over: the update policy covers the
-- caller's own row only, and the role-change trigger refuses the change.
select smoke.expect_error(
  $$update public.profiles set role = 'admin'
    where id = '44444444-4444-4444-4444-444444444444'$$,
  'FORBIDDEN',
  'clients cannot escalate a new account role by table write'
);
commit;

-- ==========================================================================
-- Suspension is respected by both authority helpers, so a suspended super
-- admin cannot invoke privileged RPCs until restored by an owner operation.
-- ==========================================================================
-- @@
reset role;
reset request.jwt.claim.sub;

update public.profiles set suspended_at = now()
where id = '33333333-3333-3333-3333-333333333333';
commit;

-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

select smoke.expect_error(
  $$select public.admin_set_user_role('asha@example.com', 'admin')$$,
  'FORBIDDEN',
  'suspended super admin cannot change roles'
);
select smoke.expect_error(
  $$select public.admin_list_user_roles()$$,
  'FORBIDDEN',
  'suspended super admin cannot list the admin roster'
);
commit;

-- @@
reset role;
reset request.jwt.claim.sub;

update public.profiles set suspended_at = null
where id = '33333333-3333-3333-3333-333333333333';
commit;

-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

select smoke.assert(
  (select jsonb_array_length(public.admin_list_user_roles())) >= 2,
  'restored super admin can list the admin roster'
);
commit;

-- ==========================================================================
-- Audit trail is append-only for clients: no read, update or delete grants.
-- ==========================================================================
-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

select smoke.expect_error(
  $$select count(*) from public.role_audit$$,
  'PG:permission denied',
  'clients cannot read the audit log'
);
select smoke.expect_error(
  $$update public.role_audit set new_role = 'admin'
    where actor_id = '33333333-3333-3333-3333-333333333333'$$,
  'PG:permission denied',
  'clients cannot rewrite audit rows'
);
select smoke.expect_error(
  $$delete from public.role_audit$$,
  'PG:permission denied',
  'clients cannot delete audit rows'
);
commit;

-- ==========================================================================
-- Availability guard: a super admin may demote the last ordinary admin
-- because the active super admin remains authoritative; restoring it works
-- through the same RPC and writes another audit row.
-- ==========================================================================
-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

select smoke.assert(
  (select public.admin_set_user_role('vikram@example.com', 'citizen') ->> 'changed') = 'true',
  'super admin can demote the last ordinary admin while a super admin remains'
);
select smoke.assert(
  (select public.admin_set_user_role('vikram@example.com', 'admin') ->> 'changed') = 'true',
  'super admin can restore an ordinary administrator'
);
commit;