-- NagarWatch database smoke tests.
-- Run by tools/db-smoke.mjs against a disposable local PostgreSQL (Postgres
-- 17) after tools/local-auth-stub.sql and every migration. Chunks separated
-- by "-- @@" execute independently; role/GUC context carries over.

-- ==========================================================================
-- SETUP: users and profiles
-- ==========================================================================
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'asha@example.com', '{"display_name":"Asha K"}'),
  ('22222222-2222-2222-2222-222222222222', 'vikram@example.com', '{"display_name":"Vikram R"}'),
  ('33333333-3333-3333-3333-333333333333', 'admin@example.com', '{"display_name":"Municipal Admin"}');
commit;

-- @@

select smoke.assert(
  (select count(*) = 3 from public.profiles),
  'profile auto-created for every new auth user'
);
select smoke.assert(
  (select display_name = 'Asha K' from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'profile display_name taken from signup metadata'
);

-- Promote the third account to admin (same procedure documented in the
-- SETUP_GUIDE: SQL editor, never a client-side action).
update public.profiles set role = 'admin'
where id = '33333333-3333-3333-3333-333333333333';
commit;

-- @@

-- ==========================================================================
-- Citizen A: report creation, idempotency, rate limits
-- ==========================================================================
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

commit;

-- @@

select smoke.assert(
  (select (public.create_report(
    'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
    'overflowing_bin', 'Bin near the bus stop is overflowing for two days.',
    12.9716, 77.5946, 'Main road bus stop')
  ) ->> 'created') = 'true',
  'create_report creates a new report'
);

insert into smoke.ctx (k, v)
select 'report_a1', (public.create_report(
  'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
  'overflowing_bin', 'BIN NEAR THE BUS STOP IS OVERFLOWING FOR TWO DAYS.',
  12.9716, 77.5946, 'Main road bus stop')
) -> 'report' ->> 'id';
commit;

-- @@

select smoke.assert(
  (
    select (public.create_report(
      'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
      'illegal_dumping', 'Different body on a network retry.',
      10.0, 10.0, null)
    ) ->> 'created') = 'false'
    and (select (public.create_report(
      'aaaaaaaa-0000-0000-0000-000000000001'::uuid,
      'illegal_dumping', 'Different body on a network retry.',
      10.0, 10.0, null)
    ) -> 'report' ->> 'id') = (select smoke.val('report_a1')),
  'duplicate client_request_id returns the ORIGINAL report (idempotency)'
);

select smoke.assert(
  (
    select count(*) = 1 from public.report_updates
    where report_id = (select smoke.val('report_a1')::uuid) and visibility = 'public'
  ),
  'public timeline row created with the report'
);
commit;

-- @@

-- Two more reports fill the 10-minute bucket (3 per 10 minutes).
select public.create_report('aaaaaaaa-0000-0000-0000-000000000002'::uuid,
  'illegal_dumping', 'Construction waste dumped near the lake.', 12.9720, 77.5950, null);
select public.create_report('aaaaaaaa-0000-0000-0000-000000000003'::uuid,
  'open_burning', 'Garbage burning behind the market.', 12.9730, 77.5960, null);
commit;

-- @@

select smoke.expect_error(
  $$select public.create_report('aaaaaaaa-0000-0000-0000-000000000004'::uuid,
    'other', null, 12.97, 77.59, null)$$,
  'RATE_LIMITED',
  '4th report within 10 minutes is rate limited (server side)'
);
commit;

-- @@

-- Validation errors do not consume quota and return stable codes.
select smoke.expect_error(
  $$select public.create_report('aaaaaaaa-0000-0000-0000-000000000006'::uuid,
    'not_a_category', null, 12.97, 77.59, null)$$,
  'INVALID_CATEGORY',
  'invalid category rejected'
);
select smoke.expect_error(
  $$select public.create_report('aaaaaaaa-0000-0000-0000-000000000007'::uuid,
    'other', repeat('x', 501), 12.97, 77.59, null)$$,
  'INVALID_DESCRIPTION',
  'description over 500 chars rejected'
);
select smoke.expect_error(
  $$select public.create_report('aaaaaaaa-0000-0000-0000-000000000008'::uuid,
    'other', null, 999, 77.59, null)$$,
  'INVALID_LOCATION',
  'latitude out of range rejected'
);
commit;

-- @@
-- (Daily-cap sequence follows. The DAILY bucket is never reset here; only the
-- 10-minute bucket is cleared between small batches.)

-- Daily bucket: 3 used so far; add 7 more in batches, then the 11th must be
-- denied by the daily cap (10 per day).
reset role;
delete from public.rate_limit_buckets where bucket_key = 'report:11111111-1111-1111-1111-111111111111:10m';
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select public.create_report('aaaaaaaa-0000-0000-0000-000000000009'::uuid, 'blocked_drain', null, 12.9801, 77.5901, null);
select public.create_report('aaaaaaaa-0000-0000-0000-00000000000a'::uuid, 'blocked_drain', null, 12.9802, 77.5902, null);
select public.create_report('aaaaaaaa-0000-0000-0000-00000000000b'::uuid, 'blocked_drain', null, 12.9803, 77.5903, null);
commit;

-- @@

reset role;
delete from public.rate_limit_buckets where bucket_key = 'report:11111111-1111-1111-1111-111111111111:10m';
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select public.create_report('aaaaaaaa-0000-0000-0000-00000000000c'::uuid, 'blocked_drain', null, 12.9804, 77.5904, null);
select public.create_report('aaaaaaaa-0000-0000-0000-00000000000d'::uuid, 'blocked_drain', null, 12.9805, 77.5905, null);
select public.create_report('aaaaaaaa-0000-0000-0000-00000000000e'::uuid, 'blocked_drain', null, 12.9806, 77.5906, null);
commit;

-- @@

reset role;
delete from public.rate_limit_buckets where bucket_key = 'report:11111111-1111-1111-1111-111111111111:10m';
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';

select public.create_report('aaaaaaaa-0000-0000-0000-00000000000f'::uuid, 'blocked_drain', null, 12.9807, 77.5907, null);
commit;

-- @@

select smoke.expect_error(
  $$select public.create_report('aaaaaaaa-0000-0000-0000-000000000010'::uuid,
    'other', null, 12.98, 77.59, null)$$,
  'RATE_LIMITED',
  '11th report in one day is rate limited (daily cap)'
);

reset role;
delete from public.rate_limit_buckets;
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
commit;

-- @@