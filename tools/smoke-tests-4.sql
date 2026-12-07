-- NagarWatch database smoke tests, part 4:
-- AI job claim/lease protocol, quotas, consent, direct pending->in_progress
-- start, overview, map data, profile column protection.

-- ==========================================================================
-- AI job protocol (runs as citizen A / admin / service_role like the Edge
-- Function would)
-- ==========================================================================
reset role;
delete from public.rate_limit_buckets;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

-- Citizen A creates a second report (no photo yet).
insert into smoke.ctx (k, v)
select 'report_a2', (public.create_report(
  'aaaaaaaa-1111-0000-0000-000000000001'::uuid,
  'uncollected_waste', 'Household waste not collected this week.',
  12.9600, 77.5800, 'Green park gate')
) -> 'report' ->> 'id'
on conflict (k) do update set v = excluded.v;
commit;

-- @@

-- service_role context (as the Edge Function).
set role service_role;

select smoke.expect_error(
  $$select public.claim_ai_job((select smoke.val('report_a2')::uuid),
    '11111111-1111-1111-1111-111111111111', false, true, 5, 20, 200, 180, 3)$$,
  'NO_PHOTO',
  'AI analysis requires an attached photograph'
);
commit;

-- @@

-- Citizen A attaches a photo to report A2.
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

insert into storage.objects (bucket_id, name, metadata)
values ('report-images',
        '11111111-1111-1111-1111-111111111111/' || (select smoke.val('report_a2')) || '/before.jpg',
        '{"mimetype":"image/jpeg","size":222222}');

select smoke.assert(
  (select (public.attach_report_image(
    (select smoke.val('report_a2')::uuid), 'before',
    '11111111-1111-1111-1111-111111111111/' || (select smoke.val('report_a2')) || '/before.jpg',
    'image/jpeg', 222222, 1600, 900
  )) ->> 'attached') = 'true',
  'before photo attached to report A2'
);
commit;

-- @@

set role service_role;

select smoke.expect_error(
  $$select public.claim_ai_job((select smoke.val('report_a2')::uuid),
    '11111111-1111-1111-1111-111111111111', false, false, 5, 20, 200, 180, 3)$$,
  'CONSENT_REQUIRED',
  'AI claim without explicit consent is refused'
);

select smoke.expect_error(
  $$select public.claim_ai_job((select smoke.val('report_a1')::uuid),
    '22222222-2222-2222-2222-222222222222', false, true, 5, 20, 200, 180, 3)$$,
  'FORBIDDEN',
  'citizen cannot request AI analysis for another citizen report'
);
commit;

-- @@

-- First claim for A2 by its owner: creates the job (attempts=1).
create temp table aijob as
  select (public.claim_ai_job((select smoke.val('report_a2')::uuid),
    '11111111-1111-1111-1111-111111111111', false, true, 5, 20, 200, 180, 3
  )) as claim;
commit;

-- @@

select smoke.assert(
  (select claim->>'state' = 'claimed' and claim->'job'->>'attempts' = '1' from aijob),
  'first AI claim returns state=claimed'
);

select smoke.assert(
  (select (public.claim_ai_job((select smoke.val('report_a2')::uuid),
    '11111111-1111-1111-1111-111111111111', false, true, 5, 20, 200, 180, 3
  )) ->> 'state') = 'processing',
  'concurrent AI claim returns the existing processing job (dedupe, no new provider call)'
);
commit;

-- @@

select smoke.assert(
  (select (public.claim_ai_job((select smoke.val('report_a1')::uuid),
    '33333333-3333-3333-3333-333333333333', true, true, 5, 20, 200, 180, 3
  )) ->> 'state') = 'claimed',
  'admin can claim an AI job for a citizen report'
);
commit;

-- @@

select smoke.assert(
  (
    select (public.finish_ai_job(
      (select (claim->'job'->>'id')::uuid from aijob),
      true,
      '{"is_waste_related":true,"category":"uncollected_waste","severity":"medium","description":"Uncollected household waste bags visible near a park gate."}'::jsonb
    )) -> 'job' ->> 'status') = 'completed',
  'finish_ai_job completes the job'
);
commit;

-- @@

select smoke.assert(
  (
    select ai_category = 'uncollected_waste'
       and ai_severity = 'medium'
       and ai_processed_at is not null
       and ai_consent_at is not null
       and category = 'uncollected_waste'
    from public.reports where id = (select smoke.val('report_a2')::uuid)
  ),
  'AI suggestion + consent timestamp stored; confirmed fields untouched'
);

select smoke.assert(
  (
    select (public.claim_ai_job((select smoke.val('report_a2')::uuid),
      '11111111-1111-1111-1111-111111111111', false, true, 5, 20, 200, 180, 3
    )) ->> 'state') = 'completed',
  'completed AI result is reused (no repeated Gemini calls)'
);
commit;

-- @@

-- Quota tests need a third photo-bearing report with NO existing job.
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

insert into storage.objects (bucket_id, name, metadata)
values ('report-images',
        '11111111-1111-1111-1111-111111111111/' ||
          (select id::text from public.reports
           where client_request_id = 'aaaaaaaa-0000-0000-0000-000000000009'::uuid) || '/before.jpg',
        '{"mimetype":"image/jpeg","size":111111}');

select smoke.assert(
  (select (public.attach_report_image(
    (select id from public.reports where client_request_id = 'aaaaaaaa-0000-0000-0000-000000000009'::uuid),
    'before',
    '11111111-1111-1111-1111-111111111111/' ||
      (select id::text from public.reports
       where client_request_id = 'aaaaaaaa-0000-0000-0000-000000000009'::uuid) || '/before.jpg',
    'image/jpeg', 111111, 800, 600
  )) ->> 'attached') = 'true',
  'before photo attached to daily-limit report for AI quota tests'
);
commit;

-- @@

set role service_role;

-- Citizen A already consumed 1 job this hour (report A2): hourly cap 1 now
-- blocks any new claim by A.
select smoke.expect_error(
  $$select public.claim_ai_job(
    (select id from public.reports where client_request_id = 'aaaaaaaa-0000-0000-0000-000000000009'::uuid),
    '11111111-1111-1111-1111-111111111111', false, true, 1, 20, 200, 180, 3)$$,
  'AI_QUOTA_EXCEEDED',
  'per-user hourly AI quota denial surfaces as AI_QUOTA_EXCEEDED'
);

-- Global budget: two jobs already consumed (A2 + admin/A1); cap 2 blocks the
-- next claim by any user.
select smoke.expect_error(
  $$select public.claim_ai_job(
    (select id from public.reports where client_request_id = 'aaaaaaaa-0000-0000-0000-000000000009'::uuid),
    '11111111-1111-1111-1111-111111111111', false, true, 5, 20, 2, 180, 3)$$,
  'AI_QUOTA_EXCEEDED',
  'global daily AI budget denial surfaces as AI_QUOTA_EXCEEDED'
);
commit;

-- @@

-- Expired lease reclaim with attempts increment; then a clean failure path.
update public.ai_analysis_jobs
set lease_expires_at = now() - interval '1 minute'
where report_id = (select smoke.val('report_a1')::uuid) and status = 'processing';

select smoke.assert(
  (
    select (public.claim_ai_job((select smoke.val('report_a1')::uuid),
      '33333333-3333-3333-3333-333333333333', true, true, 5, 20, 200, 180, 3
    )) -> 'job' ->> 'attempts') = '2',
  'expired lease allows reclaim with attempts incremented'
);

select smoke.assert(
  (select (public.finish_ai_job(
    (select id from public.ai_analysis_jobs where report_id = (select smoke.val('report_a1')::uuid)),
    false, null, 'PROVIDER_QUOTA'
  )) -> 'job' ->> 'status') = 'failed',
  'finish_ai_job records failure with a stable error code'
);
commit;

-- @@

-- ==========================================================================
-- pending -> in_progress direct start (explicit "not assigned" decision)
-- ==========================================================================
reset role;
delete from public.rate_limit_buckets;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

insert into smoke.ctx (k, v)
select 'report_c3', (public.create_report(
  'aaaaaaaa-2222-0000-0000-000000000001'::uuid,
  'illegal_dumping', 'Direct start flow check.', 13.0100, 77.6000, null
) -> 'report' ->> 'id')
on conflict (k) do update set v = excluded.v;
commit;

-- @@

set role authenticated;
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

select smoke.assert(
  (
    select (r->>'status') = 'in_progress' and (r->>'assigned_team') is null
    from (
      select public.admin_update_report((select smoke.val('report_c3')::uuid), 1,
        null, null, null, 'in_progress', null, null, null, null, null
      ) -> 'report' as r
    ) x
  ),
  'pending -> in_progress allowed without a team (explicit direct start)'
);

select smoke.assert(
  (select jsonb_array_length(public.admin_get_map_reports(null, null, null)) >= 11),
  'admin_get_map_reports returns map data for admins'
);

select smoke.assert(
  (select jsonb_typeof(public.admin_get_map_reports('pending', 'other', null)) = 'array'),
  'admin_get_map_reports filters by status/category'
);
commit;

-- @@

select smoke.assert(
  (select (public.admin_get_overview() -> 'counts' ->> 'total')::int >= 11),
  'admin_get_overview returns real counts derived from the database'
);

select smoke.assert(
  (select jsonb_typeof(public.admin_get_overview() -> 'awaiting_review') = 'array'),
  'admin_get_overview includes the awaiting-review list'
);
commit;

-- @@

-- Profile protections (citizen A context).
reset role;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select smoke.expect_error(
  $$update public.profiles set role = 'admin' where id = '11111111-1111-1111-1111-111111111111'$$,
  'PG:permission denied',
  'citizen cannot elevate own role (column-level grant)'
);
select smoke.expect_error(
  $$update public.profiles set suspended_at = now() where id = '11111111-1111-1111-1111-111111111111'$$,
  'PG:permission denied',
  'citizen cannot suspend/unsuspend own account'
);

update public.profiles set display_name = 'Asha Kulkarni'
where id = '11111111-1111-1111-1111-111111111111';

select smoke.assert(
  (select display_name = 'Asha Kulkarni' from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'citizen can update own display name'
);

select smoke.expect_error(
  $$update public.profiles set display_name = '   ' where id = '11111111-1111-1111-1111-111111111111'$$,
  'PG:check constraint',
  'empty display name rejected by check constraint'
);
commit;

-- @@

-- Storage bucket is private, JPEG-only, 5 MB cap.
reset role;
select smoke.assert(
  (select public = false and 'image/jpeg' = any(allowed_mime_types) and file_size_limit = 5242880
   from storage.buckets where id = 'report-images'),
  'report-images bucket is private, JPEG-only, 5 MB limit'
);

-- Admin role management (migration 14).
-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select smoke.expect_error(
  $$select public.admin_set_user_role('vikram@example.com', 'admin')$$,
  'FORBIDDEN',
  'citizen cannot promote another user'
);
select smoke.expect_error(
  $$select public.admin_list_user_roles()$$,
  'FORBIDDEN',
  'citizen cannot list administrators'
);
commit;

-- @@
reset role;
reset request.jwt.claim.sub;

-- Bootstrap simulation: the documented one-time SQL-owner procedure
-- (SECURITY.md) provisions the owner as super admin. This runs with table-
-- owner privileges and NO JWT identity, exactly like the Supabase SQL editor.
update public.profiles set role = 'super_admin' where id = '33333333-3333-3333-3333-333333333333';

set role authenticated;
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

select smoke.assert(
  (select public.is_super_admin()),
  'bootstrap grants super admin authority'
);
select smoke.assert(
  (select public.is_admin()),
  'super admin retains all admin capabilities'
);
select smoke.assert(
  (select public.admin_set_user_role('VIKRAM@EXAMPLE.COM', 'admin') ->> 'changed') = 'true',
  'super admin can promote a user to admin'
);
select smoke.assert(
  (select role from public.profiles where id = '22222222-2222-2222-2222-222222222222') = 'admin',
  'promotion changes the profile role'
);
select smoke.assert(
  (select jsonb_array_length(public.admin_list_user_roles()) = 2),
  'admin list includes the promoted user'
);
select smoke.expect_error(
  $$select public.admin_set_user_role('admin@example.com', 'citizen')$$,
  'PROTECTED_ACCOUNT',
  'super admin accounts are immutable through the RPC, even to their owner'
);
select smoke.expect_error(
  $$select public.admin_set_user_role('asha@example.com', 'super_admin')$$,
  'INVALID_ROLE',
  'super_admin is not an assignable target role'
);
select smoke.expect_error(
  $$select public.admin_set_user_role('vikram@example.com', 'mayor')$$,
  'INVALID_ROLE',
  'unknown target role rejected'
);
commit;

-- @@
reset role;
set role authenticated;
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

select smoke.assert(
  (select public.admin_list_user_roles() -> 0 ->> 'role') = 'super_admin',
  'admin roster lists roles with the super admin first'
);
commit;

-- Final summary is printed by tools/db-smoke.mjs.
commit;