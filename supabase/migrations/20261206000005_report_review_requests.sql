-- NagarWatch migration 05: report_review_requests.
-- Citizen "Still not resolved" requests on resolved reports.
create table public.report_review_requests (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  requester_id uuid not null references public.profiles (id) on delete cascade,
  reason text check (reason is null or char_length(btrim(reason)) <= 500),
  status text not null default 'open' check (status in ('open', 'reviewed', 'dismissed')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles (id) on delete set null
);

comment on table public.report_review_requests is
  'Citizen re-review requests. One open request per (report, requester) is enforced by a partial unique index.';

-- Prevent repeated identical open requests (spam guard).
create unique index review_requests_one_open_per_reporter
  on public.report_review_requests (report_id, requester_id)
  where status = 'open';

create index review_requests_report_idx on public.report_review_requests (report_id, created_at desc);
create index review_requests_open_idx on public.report_review_requests (status, created_at desc) where status = 'open';

alter table public.report_review_requests enable row level security;

revoke all privileges on public.report_review_requests from anon, authenticated;
grant select on public.report_review_requests to authenticated;

create policy review_requests_select_own
  on public.report_review_requests for select to authenticated
  using (requester_id = auth.uid());

create policy review_requests_select_all_admin
  on public.report_review_requests for select to authenticated
  using (public.is_admin());
