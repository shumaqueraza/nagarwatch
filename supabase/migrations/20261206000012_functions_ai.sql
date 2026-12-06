-- NagarWatch migration 12: Gemini analysis job protocol.
-- Called ONLY by the report-ai-analysis Edge Function using the service-role
-- key. The browser never talks to Gemini and never receives provider keys.
--
-- claim_ai_job implements the atomic claim/lease protocol:
--   * no job yet          -> consume per-user/global quotas, insert a job,
--                            return {state:'claimed'}
--   * job completed       -> return the cached result, no provider call
--   * job pending/active  -> return {state:'processing'}, no provider call
--   * lease expired       -> reclaim (attempts+1) if under the attempt cap
--   * job failed          -> allow a controlled retry if under the cap
-- Concurrent claims are serialized by UNIQUE(report_id) + row locking.
--
-- consent=true is mandatory and stamps reports.ai_consent_at as the audit
-- trail that the owner agreed to send the photo to Gemini.

create or replace function public.claim_ai_job(
  p_report_id uuid,
  p_requester_id uuid,
  p_is_admin boolean,
  p_consent boolean,
  p_user_hourly integer default 5,
  p_user_daily integer default 20,
  p_global_daily integer default 200,
  p_lease_seconds integer default 180,
  p_max_attempts integer default 3
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.reports;
  v_job public.ai_analysis_jobs;
  v_ok boolean;
  v_retry integer;
  v_max_retry integer := 0;
begin
  -- Validate inputs -----------------------------------------------------------
  if p_requester_id is null then
    perform public.app_error('AUTH_REQUIRED', 'A signed-in user is required.');
  end if;
  if p_consent is not true then
    perform public.app_error(
      'CONSENT_REQUIRED',
      'Explicit consent is required before a photo can be sent for AI analysis.'
    );
  end if;
  if p_user_hourly < 1 or p_user_daily < 1 or p_global_daily < 1 or p_lease_seconds < 30 or p_max_attempts < 1 then
    perform public.app_error('INVALID_REQUEST', 'AI job limits are not configured correctly.');
  end if;

  select * into v_report from public.reports where id = p_report_id for update;
  if not found then
    perform public.app_error('NOT_FOUND', 'We could not find that report.');
  end if;

  -- Only the report owner or an administrator may request analysis.
  if not (p_is_admin or v_report.reporter_id = p_requester_id) then
    perform public.app_error('FORBIDDEN', 'You can only request analysis for your own reports.');
  end if;

  -- The requester must hold an active account.
  if exists (
    select 1 from public.profiles
    where id = p_requester_id and suspended_at is not null
  ) then
    perform public.app_error('ACCOUNT_SUSPENDED', 'This account cannot request AI analysis.');
  end if;

  if v_report.photo_path is null then
    perform public.app_error('NO_PHOTO', 'Add a photograph before requesting AI analysis.');
  end if;

  -- Stamp consent (audit trail). Idempotent for repeated requests.
  if v_report.ai_consent_at is null then
    update public.reports set ai_consent_at = now() where id = v_report.id;
  end if;

  -- Existing job? ---------------------------------------------------------------
  select * into v_job from public.ai_analysis_jobs where report_id = v_report.id for update;

  if found then
    if v_job.status = 'completed' then
      -- Cached result is reused; Gemini is never called again for this report.
      return jsonb_build_object('state', 'completed', 'job', to_jsonb(v_job));
    end if;

    if v_job.status in ('pending', 'processing')
       and v_job.lease_expires_at is not null
       and v_job.lease_expires_at > now() then
      return jsonb_build_object('state', 'processing', 'job', to_jsonb(v_job));
    end if;

    -- Expired lease or failed job: controlled retry within the attempt cap.
    if v_job.attempts < p_max_attempts then
      -- Retries consume the same per-user/global quotas as fresh jobs.
      select allowed, retry_after_seconds into v_ok, v_retry
      from public.consume_rate_limit('ai:' || p_requester_id::text || ':hour', p_user_hourly, interval '1 hour');
      if not v_ok then v_max_retry := greatest(v_max_retry, v_retry); end if;

      if v_ok then
        select allowed, retry_after_seconds into v_ok, v_retry
        from public.consume_rate_limit('ai:' || p_requester_id::text || ':day', p_user_daily, interval '1 day');
        if not v_ok then v_max_retry := greatest(v_max_retry, v_retry); end if;
      end if;

      if v_ok then
        select allowed, retry_after_seconds into v_ok, v_retry
        from public.consume_rate_limit('ai:global:day', p_global_daily, interval '1 day');
        if not v_ok then v_max_retry := greatest(v_max_retry, v_retry); end if;
      end if;

      if not v_ok then
        perform public.app_error(
          'AI_QUOTA_EXCEEDED',
          'The AI analysis limit has been reached for now. Manual reporting and review continue as usual.',
          v_max_retry
        );
      end if;

      update public.ai_analysis_jobs
      set status = 'processing',
          attempts = attempts + 1,
          lease_expires_at = now() + make_interval(secs => p_lease_seconds),
          error_code = null
      where id = v_job.id
      returning * into v_job;

      return jsonb_build_object('state', 'claimed', 'job', to_jsonb(v_job));
    end if;

    return jsonb_build_object('state', 'failed', 'job', to_jsonb(v_job));
  end if;

  -- New job: consume per-user and global quotas atomically.
  select allowed, retry_after_seconds into v_ok, v_retry
  from public.consume_rate_limit('ai:' || p_requester_id::text || ':hour', p_user_hourly, interval '1 hour');
  if not v_ok then v_max_retry := greatest(v_max_retry, v_retry); end if;

  if v_ok then
    select allowed, retry_after_seconds into v_ok, v_retry
    from public.consume_rate_limit('ai:' || p_requester_id::text || ':day', p_user_daily, interval '1 day');
    if not v_ok then v_max_retry := greatest(v_max_retry, v_retry); end if;
  end if;

  if v_ok then
    select allowed, retry_after_seconds into v_ok, v_retry
    from public.consume_rate_limit('ai:global:day', p_global_daily, interval '1 day');
    if not v_ok then v_max_retry := greatest(v_max_retry, v_retry); end if;
  end if;

  if not v_ok then
    perform public.app_error(
      'AI_QUOTA_EXCEEDED',
      'The AI analysis limit has been reached for now. Manual reporting and review continue as usual.',
      v_max_retry
    );
  end if;

  begin
    insert into public.ai_analysis_jobs
      (report_id, requested_by, status, attempts, lease_expires_at)
    values
      (v_report.id, p_requester_id, 'processing', 1, now() + make_interval(secs => p_lease_seconds))
    returning * into v_job;
  exception
    when unique_violation then
      -- Lost a concurrent race: return the existing job, no provider call.
      select * into v_job from public.ai_analysis_jobs where report_id = v_report.id;
      if v_job.status = 'completed' then
        return jsonb_build_object('state', 'completed', 'job', to_jsonb(v_job));
      end if;
      return jsonb_build_object('state', 'processing', 'job', to_jsonb(v_job));
  end;

  return jsonb_build_object('state', 'claimed', 'job', to_jsonb(v_job));
end;
$$;

-- ---------------------------------------------------------------------------
-- finish_ai_job: record the outcome. On success the suggestion is stored on
-- the job AND copied to the reports.ai_* advisory fields; administrator-
-- confirmed values (reports.category / severity) are never touched.
-- ---------------------------------------------------------------------------
create or replace function public.finish_ai_job(
  p_job_id uuid,
  p_success boolean,
  p_result jsonb default null,
  p_error_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.ai_analysis_jobs;
begin
  select * into v_job from public.ai_analysis_jobs where id = p_job_id for update;
  if not found then
    perform public.app_error('NOT_FOUND', 'Unknown AI job.');
  end if;

  if p_success then
    update public.ai_analysis_jobs
    set status = 'completed', result = p_result, error_code = null, lease_expires_at = null
    where id = v_job.id
    returning * into v_job;

    update public.reports
    set ai_category = v_job.result ->> 'category',
        ai_severity = v_job.result ->> 'severity',
        ai_description = left(coalesce(v_job.result ->> 'description', ''), 600),
        ai_processed_at = now()
    where id = v_job.report_id;
  else
    update public.ai_analysis_jobs
    set status = 'failed',
        error_code = left(coalesce(p_error_code, 'PROVIDER_ERROR'), 64),
        result = null,
        lease_expires_at = null
    where id = v_job.id
    returning * into v_job;
  end if;

  return jsonb_build_object('job', to_jsonb(v_job));
end;
$$;

-- Privileges: service-role (the Edge Function) only.
revoke all on function public.claim_ai_job(uuid, uuid, boolean, boolean, integer, integer, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.finish_ai_job(uuid, boolean, jsonb, text) from public, anon, authenticated;

grant execute on function
  public.claim_ai_job(uuid, uuid, boolean, boolean, integer, integer, integer, integer, integer),
  public.finish_ai_job(uuid, boolean, jsonb, text)
to service_role;
