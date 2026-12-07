-- NagarWatch database smoke tests (part 7): admin report deletion.
-- Context from part 6: admin@example.com (33333333…) is super admin,
-- vikram@example.com (22222222…) is an ordinary admin, asha@example.com
-- (11111111…) is a citizen. Reports exist from earlier parts.

-- Choose a target as the SQL owner, then publish it for the authenticated
-- chunks below.
reset role;
drop table if exists smoke.deleted_target;
select id into smoke.deleted_target
from (select id from public.reports order by created_at desc limit 1) t;
grant select on smoke.deleted_target to authenticated, anon, service_role;
commit;

-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

-- Citizens must not be able to delete any report, even their own.
select smoke.expect_error(
  $$select public.admin_delete_report((select id from smoke.deleted_target))$$,
  'FORBIDDEN',
  'citizen cannot delete a report'
);
commit;

-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

-- An ordinary administrator can delete a report.
select smoke.assert(
  (select public.admin_delete_report((select id from smoke.deleted_target)) ->> 'deleted') = 'true',
  'administrator can delete a report'
);
select smoke.assert(
  (select count(*) = 0
   from public.reports
   where id = (select id from smoke.deleted_target)) = true,
  'deleted report is gone from the database'
);
commit;

-- @@
reset role;
reset request.jwt.claim.sub;

-- Deletion cascades the report's timeline, image metadata, review requests and AI jobs.
select smoke.assert(
  (select count(*) = 0
   from public.report_updates
   where report_id = (select id from smoke.deleted_target)) = true,
  'deleted report timeline is gone'
);
select smoke.assert(
  (select count(*) = 0
   from public.report_images
   where report_id = (select id from smoke.deleted_target)) = true,
  'deleted report image metadata is gone'
);
commit;

-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '44444444-4444-4444-4444-444444444444';

-- A suspended/ordinary-auth account is still blocked by the admin gate.
select smoke.expect_error(
  $$select public.admin_delete_report((select id from smoke.deleted_target))$$,
  'FORBIDDEN',
  'unprivileged authenticated caller cannot delete a report'
);
commit;

-- @@
reset role;
-- Mirror Supabase's default anon grants for the assertion harness only, so
-- the failure under test is the RPC execute grant, not schema access.
grant usage on schema smoke to anon;
grant execute on all functions in schema smoke to anon;
grant insert, select on smoke.results to anon;
grant usage, select on sequence smoke.results_id_seq to anon;

set role anon;

select smoke.expect_error(
  $$select public.admin_delete_report((select id from smoke.deleted_target))$$,
  'PG:permission denied',
  'anon cannot invoke report deletion (execute revoked)'
);

reset role;
revoke execute on all functions in schema smoke from anon;
revoke insert, select on smoke.results from anon;
revoke usage, select on sequence smoke.results_id_seq from anon;
revoke usage on schema smoke from anon;
commit;