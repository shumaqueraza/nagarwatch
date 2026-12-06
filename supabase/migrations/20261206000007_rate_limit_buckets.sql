-- NagarWatch migration 07: rate_limit_buckets + atomic limiter.
-- Shared, server-side rate-limit state. Clients have no table privileges at
-- all; limits are consumed atomically inside security-definer RPCs, never in
-- React state or Edge Function memory.
create table public.rate_limit_buckets (
  bucket_key text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 0 check (count >= 0),
  updated_at timestamptz not null default now()
);

comment on table public.rate_limit_buckets is
  'Sliding-window rate limit state. No grants to anon/authenticated/service_role; only definer functions touch this table.';

-- No grants at all (even service_role uses it through definer functions).
alter table public.rate_limit_buckets enable row level security;
revoke all privileges on public.rate_limit_buckets from public, anon, authenticated, service_role;

-- Atomically consume one unit from a fixed-window bucket.
-- Returns allowed=true when consumption succeeded; otherwise returns the
-- number of seconds until the current window ends.
--
-- Concurrency: the INSERT ... ON CONFLICT DO UPDATE takes a row lock on the
-- bucket key, so simultaneous requests are serialized by PostgreSQL itself.
create or replace function public.consume_rate_limit(
  p_key text,
  p_max integer,
  p_window interval
)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row record;
begin
  insert into public.rate_limit_buckets as b (bucket_key, window_start, count)
  values (p_key, now(), 1)
  on conflict (bucket_key) do update
    set window_start = case
          when b.window_start <= now() - p_window then now()
          else b.window_start
        end,
        count = case
          when b.window_start <= now() - p_window then 1
          else b.count + 1
        end,
        updated_at = now()
  -- Only consume when the window expired or the bucket is below its cap.
  where b.window_start <= now() - p_window or b.count < p_max
  returning window_start, count into v_row;

  if v_row is null then
    -- Rejected: report when the window resets.
    select window_start into v_row
    from public.rate_limit_buckets
    where bucket_key = p_key;
    return query select
      false,
      greatest(1, ceil(extract(epoch from (v_row.window_start + p_window - now())))::integer);
  else
    return query select true, 0;
  end if;
end;
$$;

revoke all on function public.consume_rate_limit(text, integer, interval) from public, anon, authenticated;
