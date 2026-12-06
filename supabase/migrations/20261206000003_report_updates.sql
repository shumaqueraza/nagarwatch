-- NagarWatch migration 03: report_updates.
-- Append-only timeline. Citizens see only 'public' rows for their own
-- reports; admins see both visibilities. Nobody can rewrite or delete rows.
create table public.report_updates (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  from_status text,
  to_status text,
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  visibility text not null default 'public' check (visibility in ('public', 'internal')),
  created_at timestamptz not null default now()
);

comment on table public.report_updates is
  'Append-only audit/timeline rows. Internal rows must never be returned to citizens.';

create index report_updates_report_created_idx on public.report_updates (report_id, created_at desc);
create index report_updates_visibility_idx on public.report_updates (report_id, visibility, created_at desc);

alter table public.report_updates enable row level security;

revoke all privileges on public.report_updates from anon, authenticated;
grant select on public.report_updates to authenticated;

create policy report_updates_select_public_own
  on public.report_updates for select to authenticated
  using (
    visibility = 'public'
    and exists (
      select 1 from public.reports r
      where r.id = report_id and r.reporter_id = auth.uid()
    )
  );

create policy report_updates_select_all_admin
  on public.report_updates for select to authenticated
  using (public.is_admin());
