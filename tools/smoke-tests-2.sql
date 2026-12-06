-- NagarWatch database smoke tests, part 2:
-- images + storage RLS, citizen/admin separation, lifecycle transitions,
-- concurrency, review requests, AI job protocol.
-- Requires smoke-tests.sql to have run first (users A/B/admin exist).

-- ==========================================================================
-- Image upload simulation + storage RLS (citizen A owns the folder)
-- ==========================================================================
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
commit;

-- @@

-- Simulate a client upload into A's own folder (allowed by policy).
insert into storage.objects (bucket_id, name, metadata)
values ('report-images',
        '11111111-1111-1111-1111-111111111111/' || (select smoke.val('report_a1')) || '/before.jpg',
        '{"mimetype":"image/jpeg","size":123456}');

select smoke.assert(
  (select count(*) = 1 from storage.objects
   where name = '11111111-1111-1111-1111-111111111111/' || (select smoke.val('report_a1')) || '/before.jpg'),
  'citizen can upload to own folder'
);

-- Attaching the image records metadata + pointer in one transaction.
select smoke.assert(
  (select (public.attach_report_image(
    (select smoke.val('report_a1')::uuid), 'before',
    '11111111-1111-1111-1111-111111111111/' || (select smoke.val('report_a1')) || '/before.jpg',
    'image/jpeg', 123456, 1600, 1200
  )) ->> 'attached') = 'true',
  'attach_report_image attaches the before photo'
);
commit;

-- @@

select smoke.assert(
  (
    select (public.attach_report_image(
      (select smoke.val('report_a1')::uuid), 'before',
      '11111111-1111-1111-1111-111111111111/' || (select smoke.val('report_a1')) || '/before.jpg',
      'image/jpeg', 123456, 1600, 1200
    )) ->> 'attached') = 'false',
  'attach_report_image is idempotent on retry'
);

select smoke.assert(
  (select photo_path is not null and version = 2 from public.reports where id = (select smoke.val('report_a1')::uuid)),
  'photo pointer stored and version incremented on first attach'
);

select smoke.assert(
  (select count(*) = 1 from public.report_images
   where report_id = (select smoke.val('report_a1')::uuid) and kind = 'before'
     and mime_type = 'image/jpeg' and byte_size = 123456 and width = 1600 and height = 1200
     and owner_id = '11111111-1111-1111-1111-111111111111'),
  'report_images metadata row recorded with owner, size and dimensions'
);
commit;

-- @@

-- Invalid attachments are rejected.
select smoke.expect_error(
  $$select public.attach_report_image(
    (select smoke.val('report_a1')::uuid), 'before',
    '11111111-1111-1111-1111-111111111111/' || (select smoke.val('report_a1')) || '/before.webp',
    'image/jpeg', 123456, 1600, 1200)$$,
  'INVALID_IMAGE_PATH',
  'attachment path must match the deterministic object layout'
);
select smoke.expect_error(
  $$select public.attach_report_image(
    (select smoke.val('report_a1')::uuid), 'after',
    '11111111-1111-1111-1111-111111111111/' || (select smoke.val('report_a1')) || '/after.jpg',
    'image/jpeg', 123456, 1600, 1200)$$,
  'FORBIDDEN',
  'citizen cannot attach an after (resolution) photo'
);
select smoke.expect_error(
  $$select public.attach_report_image(
    (select smoke.val('report_a1')::uuid), 'before',
    '11111111-1111-1111-1111-111111111111/' || (select smoke.val('report_a1')) || '/before.jpg',
    'image/png', 123456, 1600, 1200)$$,
  'INVALID_IMAGE_TYPE',
  'only JPEG photos are accepted'
);
commit;

-- @@

-- Storage RLS: citizen A cannot touch citizen B's folder.
set role authenticated;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';

select smoke.assert(
  (select count(*) = 0 from storage.objects
   where name like '11111111-1111-1111-1111-111111111111/%'),
  'citizen B cannot SEE citizen A storage objects'
);

select smoke.expect_error(
  $$insert into storage.objects (bucket_id, name)
    values ('report-images', '11111111-1111-1111-1111-111111111111/99999999-9999-9999-9999-999999999999/before.jpg')$$,
  'PG:row-level security',
  'citizen B cannot UPLOAD into citizen A folder'
);

select smoke.expect_error(
  $$select public.attach_report_image(
    (select smoke.val('report_a1')::uuid), 'before',
    '22222222-2222-2222-2222-222222222222/' || (select smoke.val('report_a1')) || '/before.jpg',
    'image/jpeg', 123, 100, 100)$$,
  'FORBIDDEN',
  'citizen B cannot attach an image to citizen A report'
);
commit;

-- @@

-- Citizen B cannot read citizen A's reports or internal data.
select smoke.assert(
  (select count(*) = 0 from public.reports where reporter_id = '11111111-1111-1111-1111-111111111111'),
  'citizen B cannot SELECT citizen A reports (RLS)'
);

select smoke.assert(
  (select count(*) = 0 from public.report_images where owner_id = '11111111-1111-1111-1111-111111111111'),
  'citizen B cannot SELECT citizen A image metadata (RLS)'
);

select smoke.expect_error(
  $$select public.get_my_report_detail((select smoke.val('report_a1')::uuid))$$,
  'NOT_FOUND',
  'citizen B cannot open citizen A report detail via RPC'
);

-- Internal notes are invisible to citizens (none exist yet; also verify
-- direct table DML is blocked).
select smoke.expect_error(
  $$insert into public.report_updates (report_id, message, visibility)
    values ((select smoke.val('report_a1')::uuid), 'spoofed update', 'public')$$,
  'PG:permission denied',
  'citizens cannot INSERT timeline rows directly'
);
select smoke.expect_error(
  $$update public.report_updates set message = 'rewritten'$$,
  'PG:permission denied',
  'timeline is append-only for citizens (no UPDATE grant)'
);
select smoke.expect_error(
  $$insert into public.reports (reporter_id, client_request_id, category, latitude, longitude)
    values ('22222222-2222-2222-2222-222222222222', gen_random_uuid(), 'other', 0, 0)$$,
  'PG:permission denied',
  'citizens cannot INSERT reports directly (RPC-only writes)'
);
select smoke.expect_error(
  $$update public.reports set status = 'resolved'$$,
  'PG:permission denied',
  'citizens cannot UPDATE reports directly'
);
select smoke.expect_error(
  $$select count(*) from public.rate_limit_buckets$$,
  'PG:permission denied',
  'rate limit state is not exposed to clients'
);
select smoke.expect_error(
  $$select public.admin_list_reports(1, 25, null, null, null, null, null, null)$$,
  'FORBIDDEN',
  'citizen cannot call admin RPCs'
);
select smoke.expect_error(
  $$select public.admin_get_overview()$$,
  'FORBIDDEN',
  'citizen cannot call admin overview'
);
commit;

-- @@

-- Citizen A: my reports pagination + detail shape
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select smoke.assert(
  (
    select (r->>'total')::int = 10 and jsonb_array_length(r->'items') = 5
    from (select public.get_my_reports(1, 5, null) as r) x
  ),
  'get_my_reports paginates server-side (10 total, page size 5)'
);

select smoke.assert(
  (
    select (r->>'total')::int = 10 and jsonb_array_length(r->'items') = 5
    from (select public.get_my_reports(2, 5, null) as r) x
  ),
  'get_my_reports second page returns the remaining 5'
);

select smoke.assert(
  (
    select (r->>'total')::int = 10
    from (select public.get_my_reports(1, 50, 'pending') as r) x
  ),
  'get_my_reports status filter works (all 10 reports pending at this point)'
);

select smoke.assert(
  (
    select jsonb_typeof(d->'updates') = 'array'
       and jsonb_typeof(d->'images') = 'array'
       and jsonb_typeof(d->'review_requests') = 'array'
       and (d->'report' ->> 'client_request_id') is null
    from (select public.get_my_report_detail((select smoke.val('report_a1')::uuid)) as d) x
  ),
  'get_my_report_detail returns updates/images/requests and hides idempotency key'
);
commit;

-- @@