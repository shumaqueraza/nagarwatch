-- NagarWatch database smoke tests, part 3:
-- admin lifecycle, optimistic concurrency, review requests, AI job protocol.

-- ==========================================================================
-- Admin lifecycle: assign -> in progress -> resolved (with evidence)
-- ==========================================================================
set role authenticated;
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';
commit;

-- @@

-- Track the version we are working against.
insert into smoke.ctx (k, v) values ('report_id', (select smoke.val('report_a1')))
on conflict (k) do update set v = excluded.v;
commit;

-- @@

-- Rejection without a reason / resolution without a note are blocked; and
-- so is an illegal transition. current version is 2 (photo attach bumped it).
select smoke.expect_error(
  $$select public.admin_update_report((select smoke.val('report_id')::uuid), 2,
    null, null, null, 'rejected', null, null, null, null, null)$$,
  'INVALID_REJECTION_REASON',
  'rejection requires a reason'
);

-- (resolution-note requirement is asserted later, once the report is
-- in_progress and resolved is actually a legal transition)
-- pending -> in_progress directly (explicit "not assigned" decision) is
-- ALLOWED per the PRD; exercised later on a fresh report. Nothing to test
-- here yet.
commit;

-- @@

select smoke.expect_error(
  $$select public.admin_update_report((select smoke.val('report_id')::uuid), 2,
    null, null, null, 'assigned', null, null, null, null, null)$$,
  'INVALID_ASSIGNED_TEAM',
  'assignment requires a team name'
);

select smoke.assert(
  (
    select (r->>'status') = 'assigned' and (r->>'version')::int = 3
    from (
      select public.admin_update_report((select smoke.val('report_id')::uuid), 2,
        null, 'medium', 'Ward 3 Sanitation Crew', 'assigned', null, null, null, null, null
      ) -> 'report' as r
    ) x
  ),
  'pending -> assigned with team and severity succeeds; version incremented'
);
commit;

-- @@

-- Optimistic concurrency: a stale expected_version must not overwrite.
select smoke.expect_error(
  $$select public.admin_update_report((select smoke.val('report_id')::uuid), 2,
    null, null, null, 'in_progress', null, null, null, null, null)$$,
  'VERSION_CONFLICT',
  'stale expected_version raises VERSION_CONFLICT instead of overwriting'
);

select smoke.assert(
  (
    select (r->>'status') = 'in_progress' and (r->>'version')::int = 4
    from (
      select public.admin_update_report((select smoke.val('report_id')::uuid), 3,
        null, null, null, 'in_progress', null, null, null, null, null
      ) -> 'report' as r
    ) x
  ),
  'assigned -> in_progress with fresh version succeeds'
);
commit;

-- @@

-- Admin uploads the after (resolution) photo into the report folder.
insert into storage.objects (bucket_id, name, metadata)
values ('report-images',
        '11111111-1111-1111-1111-111111111111/' || (select smoke.val('report_id')) || '/after.jpg',
        '{"mimetype":"image/jpeg","size":98765}');

select smoke.assert(
  (select (public.attach_report_image(
    (select smoke.val('report_id')::uuid), 'after',
    '11111111-1111-1111-1111-111111111111/' || (select smoke.val('report_id')) || '/after.jpg',
    'image/jpeg', 98765, 1600, 1100
  )) ->> 'attached') = 'true',
  'admin can attach the after (resolution) photo'
);
commit;

-- @@

select smoke.expect_error(
  $$select public.admin_update_report((select smoke.val('report_id')::uuid), 5,
    null, null, null, 'resolved', null, null, null, null, null)$$,
  'INVALID_RESOLUTION_NOTE',
  'resolution requires a resolution note (tested while in_progress)'
);

select smoke.assert(
  (
    select (r->>'status') = 'resolved'
       and (r->>'version')::int = 6
       and (r->>'resolution_note') is not null
       and (r->>'resolution_photo_path') is not null
    from (
      select public.admin_update_report((select smoke.val('report_id')::uuid), 5,
        null, null, null, 'resolved', null, null, null,
        'Bin emptied and area cleaned by Ward 3 crew.', null
      ) -> 'report' as r
    ) x
  ),
  'in_progress -> resolved with note succeeds (after-photo attach bumped version to 5)'
);

select smoke.expect_error(
  $$select public.admin_update_report((select smoke.val('report_id')::uuid), 6,
    null, null, null, 'rejected', null, null, 'no longer relevant', null, null)$$,
  'INVALID_TRANSITION',
  'resolved -> rejected is not an allowed transition'
);

select smoke.expect_error(
  $$select public.admin_update_report((select smoke.val('report_id')::uuid), 6,
    null, null, null, 'in_progress', null, null, null, null, null)$$,
  'INVALID_REOPEN_JUSTIFICATION',
  'resolved -> in_progress requires a written justification'
);
commit;

-- @@

-- Citizen sees the resolution; then requests re-review.
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select smoke.assert(
  (
    select d->'report'->>'status' = 'resolved'
       and jsonb_array_length(d->'updates') >= 4
    from (select public.get_my_report_detail((select smoke.val('report_id')::uuid)) as d) x
  ),
  'citizen sees resolved status and the public timeline'
);

select smoke.assert(
  (
    select jsonb_array_length(d->'updates') = (
      select count(*) from public.report_updates
      where report_id = (select smoke.val('report_id')::uuid) and visibility = 'public'
    )
    from (select public.get_my_report_detail((select smoke.val('report_id')::uuid)) as d) x
  ),
  'citizen timeline excludes internal rows'
);

select smoke.assert(
  (select (public.citizen_request_review((select smoke.val('report_id')::uuid), 'There is still waste near the corner.') ) -> 'request' ->> 'status') = 'open',
  'citizen can request re-review of a resolved report'
);
commit;

-- @@

select smoke.expect_error(
  $$select public.citizen_request_review((select smoke.val('report_id')::uuid), 'again')$$,
  'DUPLICATE_REQUEST',
  'a second open review request for the same report is blocked (spam guard)'
);

-- Citizen B cannot see or touch A's review requests.
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

select smoke.assert(
  (select count(*) = 0 from public.report_review_requests
   where requester_id = '11111111-1111-1111-1111-111111111111'),
  'citizen B cannot SELECT citizen A review requests (RLS)'
);

select smoke.expect_error(
  $$select public.admin_review_request(
    (select id from public.report_review_requests where report_id = (select smoke.val('report_id')::uuid) limit 1),
    'reviewed', null)$$,
  'FORBIDDEN',
  'citizen cannot call admin_review_request'
);
commit;

-- @@

-- Admin acknowledges the request by reopening with justification.
set role authenticated;
set request.jwt.claim.sub = '33333333-3333-3333-3333-333333333333';

with req as (
  select id from public.report_review_requests
  where report_id = (select smoke.val('report_id')::uuid) and status = 'open' limit 1
)
select smoke.assert(
  (
    select (resp->'request'->>'status') = 'reviewed'
       and (resp->'report'->>'status') = 'in_progress'
    from (
      select public.admin_review_request((select id from req), 'reopen',
        'Confirmed with the citizen; reopening for another pickup.') as resp
    ) x
  ),
  'admin_review_request reopen moves report to in_progress'
);
commit;

-- @@

select smoke.expect_error(
  $$select public.admin_review_request(
    (select id from public.report_review_requests where report_id = (select smoke.val('report_id')::uuid) limit 1),
    'reviewed', null)$$,
  'INVALID_STATE',
  'handling an already-reviewed request is blocked'
);

-- Reject flow with reason (terminal state): only pending reports can be
-- rejected, so use one of citizen A's still-pending reports.
select smoke.assert(
  (
    select (r->>'status') = 'rejected' and (r->>'rejection_reason') is not null
    from (
      select public.admin_update_report(
        (select id from public.reports where client_request_id = 'aaaaaaaa-0000-0000-0000-00000000000b'::uuid),
        1,
        null, null, null, 'rejected', null, null,
        'Verified as household waste already collected.', null, null
      ) -> 'report' as r
    ) x
  ),
  'rejection with reason succeeds from pending'
);

select smoke.expect_error(
  $$select public.admin_update_report(
    (select id from public.reports where client_request_id = 'aaaaaaaa-0000-0000-0000-00000000000b'::uuid),
    2,
    null, null, null, 'in_progress', null, null, null, null, null)$$,
  'INVALID_TRANSITION',
  'rejected is terminal in v1'
);
commit;

-- @@

-- Internal note / public update: append-only rows without field changes.
with before_state as (
  select version from public.reports where id = (select smoke.val('report_id')::uuid)
)
select smoke.assert(
  (
    select (r->>'version')::int = (select version from before_state) + 1
       and (r->>'status') = 'in_progress'
    from (
      select public.admin_update_report((select smoke.val('report_id')::uuid),
        (select version from before_state),
        null, null, null, null, null, 'Internal: crew reported road blocked before site visit.', null, null, null
      ) -> 'report' as r
    ) x
  ),
  'internal note bumps version (audit) but changes no report fields'
);

select smoke.assert(
  (
    select count(*) = 1 from public.report_updates
    where report_id = (select smoke.val('report_id')::uuid)
      and visibility = 'internal'
      and message like '%road blocked%'
  ),
  'internal note stored with internal visibility'
);

select public.admin_update_report((select smoke.val('report_id')::uuid),
  (select version from public.reports where id = (select smoke.val('report_id')::uuid)),
  null, null, null, null, 'Crew dispatched to the site again.', null, null, null, null
);

select smoke.assert(
  (
    select count(*) = 1 from public.report_updates
    where report_id = (select smoke.val('report_id')::uuid)
      and visibility = 'public'
      and message = 'Crew dispatched to the site again.'
  ),
  'public update message stored'
);
commit;

-- @@