-- NagarWatch migration 02: reports.
-- The core report record. Clients never INSERT/UPDATE/DELETE directly:
-- creation happens through public.create_report and every later change
-- through admin RPCs, which validate ownership, transitions and concurrency.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  client_request_id uuid not null,
  category text not null check (category in (
    'overflowing_bin', 'illegal_dumping', 'uncollected_waste',
    'open_burning', 'blocked_drain', 'other'
  )),
  description text check (description is null or char_length(btrim(description)) <= 500),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  landmark text check (landmark is null or char_length(btrim(landmark)) between 1 and 120),
  status text not null default 'pending' check (status in (
    'pending', 'assigned', 'in_progress', 'resolved', 'rejected'
  )),
  severity text check (severity is null or severity in ('low', 'medium', 'high')),
  assigned_team text check (assigned_team is null or char_length(btrim(assigned_team)) between 1 and 80),
  -- PRIVATE storage paths inside the report-images bucket, e.g.
  -- "{reporter_id}/{report_id}/before.jpg". Never public URLs; viewing is
  -- authorized through short-lived signed URLs guarded by storage RLS.
  photo_path text,
  resolution_photo_path text,
  resolution_note text check (resolution_note is null or char_length(btrim(resolution_note)) <= 1000),
  rejection_reason text check (rejection_reason is null or char_length(btrim(rejection_reason)) <= 500),
  -- AI fields are suggestions only, written exclusively by the server.
  ai_category text check (ai_category is null or ai_category in (
    'overflowing_bin', 'illegal_dumping', 'uncollected_waste',
    'open_burning', 'blocked_drain', 'other'
  )),
  ai_severity text check (ai_severity is null or ai_severity in ('low', 'medium', 'high')),
  ai_description text,
  ai_processed_at timestamptz,
  -- Explicit owner consent (timestamp) to send this report's photograph to
  -- the Gemini API. Set only through server RPCs; required before any job.
  ai_consent_at timestamptz,
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Submission idempotency: the authoritative duplicate-prevention key.
  constraint reports_reporter_client_request_unique unique (reporter_id, client_request_id)
);

comment on table public.reports is
  'Citizen waste reports. status/severity/assignment/AI/resolution fields are server-written only.';

create index reports_reporter_created_idx on public.reports (reporter_id, created_at desc);
create index reports_status_created_idx on public.reports (status, created_at desc);
create index reports_category_idx on public.reports (category);
create index reports_severity_idx on public.reports (severity);
create index reports_updated_idx on public.reports (updated_at desc);

create trigger reports_set_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();

-- Privileges and RLS ----------------------------------------------------------
alter table public.reports enable row level security;

revoke all privileges on public.reports from anon, authenticated;
grant select on public.reports to authenticated;

create policy reports_select_own
  on public.reports for select to authenticated
  using (reporter_id = auth.uid());

create policy reports_select_all_admin
  on public.reports for select to authenticated
  using (public.is_admin());
