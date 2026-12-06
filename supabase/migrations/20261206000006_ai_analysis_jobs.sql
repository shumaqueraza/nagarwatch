-- NagarWatch migration 06: ai_analysis_jobs.
-- Exactly one controlled Gemini analysis per report. UNIQUE(report_id) plus
-- the claim_ai_job lease protocol (migration 12) guarantee that concurrent
-- requests never trigger repeated provider calls.
create table public.ai_analysis_jobs (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null unique references public.reports (id) on delete cascade,
  requested_by uuid not null references public.profiles (id),
  status text not null check (status in ('pending', 'processing', 'completed', 'failed')),
  attempts integer not null default 0 check (attempts between 0 and 100),
  lease_expires_at timestamptz,
  result jsonb,
  -- Stable short error code only. Never secrets, never raw provider payloads.
  error_code text check (error_code is null or char_length(error_code) <= 64),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.ai_analysis_jobs is
  'Gemini analysis jobs. Written exclusively by the report-ai-analysis Edge Function via security-definer RPCs.';

create index ai_jobs_status_idx on public.ai_analysis_jobs (status, updated_at desc);

create trigger ai_jobs_set_updated_at
  before update on public.ai_analysis_jobs
  for each row execute function public.set_updated_at();

alter table public.ai_analysis_jobs enable row level security;

revoke all privileges on public.ai_analysis_jobs from anon, authenticated;
grant select on public.ai_analysis_jobs to authenticated;

create policy ai_jobs_select_own
  on public.ai_analysis_jobs for select to authenticated
  using (requested_by = auth.uid());

create policy ai_jobs_select_all_admin
  on public.ai_analysis_jobs for select to authenticated
  using (public.is_admin());
