-- NagarWatch database smoke tests (part 5): super-admin hierarchy security.
-- Verifies the privilege-escalation fix from migration 15. Context carried
-- from part 4: admin@example.com (33333333…) is super admin, vikram@example.com
-- (22222222…) is an ordinary admin, asha@example.com (11111111…) is a citizen.

-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

-- 1+2: an ordinary administrator cannot demote or remove the super admin.
select smoke.expect_error(
  $$select public.admin_set_user_role('admin@example.com', 'citizen')$$,
  'FORBIDDEN',
  'admin cannot demote the super admin'
);
select smoke.expect_error(
  $$select public.admin_set_user_role('admin@example.com', 'admin')$$,
  'FORBIDDEN',
  'admin cannot modify the super admin account in any direction'
);

-- 3: an ordinary administrator cannot promote another user.
select smoke.expect_error(
  $$select public.admin_set_user_role('asha@example.com', 'admin')$$,
  'FORBIDDEN',
  'admin cannot promote another user'
);

-- 4: an ordinary administrator cannot change their own role.
select smoke.expect_error(
  $$select public.admin_set_user_role('vikram@example.com', 'citizen')$$,
  'FORBIDDEN',
  'admin cannot change their own role'
);

-- 7a: direct table writes to profiles.role are blocked by column grants.
select smoke.expect_error(
  $$update public.profiles set role = 'admin' where id = '11111111-1111-1111-1111-111111111111'$$,
  'PG:permission denied',
  'direct role write via the table API is permission-denied'
);

commit;

-- @@
reset role;
-- The assertion helpers live in the smoke schema; a real anon caller would
-- not reach them, so this chunk temporarily mirrors Supabase's default anon
-- grants for the harness only.
grant usage on schema smoke to anon;
grant execute on all functions in schema smoke to anon;
grant insert, select on smoke.results to anon;
grant usage, select on sequence smoke.results_id_seq to anon;
set role anon;

-- 6: unauthenticated callers cannot invoke privileged operations.
select smoke.expect_error(
  $$select public.admin_set_user_role('asha@example.com', 'admin')$$,
  'PG:permission denied',
  'anon cannot invoke role management (execute revoked)'
);
select smoke.expect_error(
  $$select public.admin_list_user_roles()$$,
  'PG:permission denied',
  'anon cannot list the admin roster (execute revoked)'
);

reset role;
revoke execute on all functions in schema smoke from anon;
revoke insert, select on smoke.results from anon;
revoke usage, select on sequence smoke.results_id_seq from anon;
revoke usage on schema smoke from anon;
commit;

-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

-- 5: the super admin can manage ordinary administrator accounts.
select smoke.assert(
  (select public.admin_set_user_role('asha@example.com', 'admin') ->> 'changed') = 'true',
  'super admin promotes an ordinary admin'
);
select smoke.assert(
  (select public.admin_set_user_role('asha@example.com', 'citizen') ->> 'changed') = 'true',
  'super admin demotes an ordinary admin'
);

commit;

-- @@
reset role;
reset request.jwt.claim.sub;

-- Audit trail: every role change is recorded with actor, target and roles.
-- Reviewing the audit log is an SQL-owner operation, mirroring production.
select smoke.assert(
  (select count(*) from public.role_audit) >= 3,
  'role changes are written to the audit log'
);
select smoke.assert(
  (select count(*) from public.role_audit where actor_id = '33333333-3333-3333-3333-333333333333') =
  (select count(*) from public.role_audit),
  'audit rows attribute the acting super admin'
);
commit;

-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

-- The audit log itself is not client-readable.
select smoke.expect_error(
  $$select count(*) from public.role_audit$$,
  'PG:permission denied',
  'clients cannot read the audit log'
);
commit;

-- @@
reset role;

-- 7b: the protect trigger is the second layer. Simulate a misconfigured
-- grant (role column widened), then confirm a non-super admin is still
-- blocked by the trigger itself.
grant update (role) on public.profiles to authenticated;

set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select smoke.expect_error(
  $$update public.profiles set role = 'citizen' where id = auth.uid()$$,
  'FORBIDDEN',
  'trigger blocks role writes even with widened grants'
);
revoke update (role) on public.profiles from authenticated;
commit;

-- Final summary is printed by tools/db-smoke.mjs.
