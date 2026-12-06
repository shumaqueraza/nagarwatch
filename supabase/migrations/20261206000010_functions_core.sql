-- NagarWatch migration 10: core citizen RPCs.
-- All citizen mutations run through these security-definer functions so that
-- validation, rate limits, idempotency and timeline writes happen in the
-- database, not only in the browser.
--
-- Structured errors: every failure uses public.app_error(code, message[, retry_after])
-- and the raised message body is JSON that clients parse.

create or replace function public.status_label(p_status text)
returns text
language sql
immutable
as $$
  select case p_status
    when 'pending' then 'Pending review'
    when 'assigned' then 'Assigned'
    when 'in_progress' then 'In progress'
    when 'resolved' then 'Resolved'
    when 'rejected' then 'Rejected'
    else p_status
  end;
$$;

-- ---------------------------------------------------------------------------
-- create_report
-- Idempotent report creation for authenticated citizens.
-- The (reporter_id, client_request_id) unique constraint is the authoritative
-- duplicate prevention; a retry with the same key returns the original row.
-- ---------------------------------------------------------------------------
create or replace function public.create_report(
  p_client_request_id uuid,
  p_category text,
  p_description text,
  p_latitude double precision,
  p_longitude double precision,
  p_landmark text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_existing public.reports;
  v_report public.reports;
  v_description text;
  v_landmark text;
  v_ok boolean;
  v_retry integer := 0;
  v_similar integer := 0;
begin
  if v_uid is null then
    perform public.app_error('AUTH_REQUIRED', 'Please sign in to submit a report.');
  end if;

  -- Suspended accounts cannot submit reports.
  if exists (select 1 from public.profiles where id = v_uid and suspended_at is not null) then
    perform public.app_error(
      'ACCOUNT_SUSPENDED',
      'This account cannot submit reports. Contact the municipal team if you think this is a mistake.'
    );
  end if;

  -- Idempotent replay: return the already-created report.
  select * into v_existing
  from public.reports
  where reporter_id = v_uid and client_request_id = p_client_request_id;

  if found then
    return jsonb_build_object('created', false, 'report', to_jsonb(v_existing));
  end if;

  -- Validation -------------------------------------------------------------
  if p_client_request_id is null then
    perform public.app_error('INVALID_REQUEST', 'A submission reference is required.');
  end if;

  if p_category is null or p_category not in (
    'overflowing_bin', 'illegal_dumping', 'uncollected_waste',
    'open_burning', 'blocked_drain', 'other'
  ) then
    perform public.app_error('INVALID_CATEGORY', 'Choose a problem category.');
  end if;

  if p_latitude is null or p_latitude < -90 or p_latitude > 90
     or p_longitude is null or p_longitude < -180 or p_longitude > 180 then
    perform public.app_error('INVALID_LOCATION', 'Choose the report location on the map.');
  end if;

  v_description := nullif(btrim(coalesce(p_description, '')), '');
  if v_description is not null and char_length(v_description) > 500 then
    perform public.app_error('INVALID_DESCRIPTION', 'The description is limited to 500 characters.');
  end if;

  v_landmark := nullif(btrim(coalesce(p_landmark, '')), '');
  if v_landmark is not null and char_length(v_landmark) > 120 then
    perform public.app_error('INVALID_LANDMARK', 'The landmark is limited to 120 characters.');
  end if;

  -- Rate limits (server-enforced). Consumed only when a new report would be
  -- created; idempotent replays above never consume quota. If the first
  -- bucket allows and the second denies, the first stays consumed - a
  -- deliberate, conservative trade-off to keep the limiter atomic.
  select allowed, retry_after_seconds into v_ok, v_retry
  from public.consume_rate_limit('report:' || v_uid::text || ':10m', 3, interval '10 minutes');
  if not v_ok then
    perform public.app_error(
      'RATE_LIMITED',
      'You have submitted the maximum number of reports for now. Please try again in a few minutes.',
      v_retry
    );
  end if;

  select allowed, retry_after_seconds into v_ok, v_retry
  from public.consume_rate_limit('report:' || v_uid::text || ':day', 10, interval '1 day');
  if not v_ok then
    perform public.app_error(
      'RATE_LIMITED',
      'You have reached the daily limit of 10 reports. Please try again tomorrow.',
      v_retry
    );
  end if;

  -- Insert with idempotency race protection ---------------------------------
  begin
    insert into public.reports
      (reporter_id, client_request_id, category, description, latitude, longitude, landmark)
    values
      (v_uid, p_client_request_id, p_category, v_description, p_latitude, p_longitude, v_landmark)
    returning * into v_report;
  exception
    when unique_violation then
      -- A concurrent retry created the row first: return it, create nothing.
      select * into v_existing
      from public.reports
      where reporter_id = v_uid and client_request_id = p_client_request_id;
      return jsonb_build_object('created', false, 'report', to_jsonb(v_existing));
  end;

  -- Soft duplicate warning (never a rejection): similar recent report nearby.
  select count(*)::integer into v_similar
  from public.reports r
  where r.category = v_report.category
    and r.status <> 'rejected'
    and r.id <> v_report.id
    and r.created_at >= now() - interval '24 hours'
    and abs(r.latitude - v_report.latitude) < 0.002
    and abs(r.longitude - v_report.longitude) < 0.002;

  -- Public timeline entry in the same transaction as the insert.
  insert into public.report_updates
    (report_id, actor_id, from_status, to_status, message, visibility)
  values
    (v_report.id, v_uid, null, 'pending',
     'Report received. It will be reviewed by the municipal team.', 'public');

  return jsonb_build_object(
    'created', true,
    'report', to_jsonb(v_report),
    'similar_recent_count', v_similar
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- attach_report_image
-- Called by the client AFTER a successful storage upload. Idempotent: safe
-- to retry after a network failure. Writes the report_images metadata row
-- and the reports photo pointer in ONE transaction, so storage/DB drift is
-- limited to "object exists but not attached" (cleaned by the storage
-- cleanup function, never the reverse).
--   kind 'before' = citizen's original photo (owner only)
--   kind 'after'  = administrator's resolution photo (admins only)
-- ---------------------------------------------------------------------------
create or replace function public.attach_report_image(
  p_report_id uuid,
  p_kind text,
  p_storage_path text,
  p_mime_type text,
  p_byte_size integer,
  p_width integer,
  p_height integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_report public.reports;
  v_is_admin boolean := public.is_admin();
begin
  if v_uid is null then
    perform public.app_error('AUTH_REQUIRED', 'Please sign in to continue.');
  end if;

  if p_kind not in ('before', 'after') then
    perform public.app_error('INVALID_REQUEST', 'Unknown image kind.');
  end if;

  select * into v_report from public.reports where id = p_report_id;
  if not found then
    perform public.app_error('NOT_FOUND', 'We could not find that report.');
  end if;

  -- Authorization: only the report owner attaches 'before', only admins
  -- attach 'after' evidence.
  if p_kind = 'before' then
    if v_report.reporter_id <> v_uid and not v_is_admin then
      perform public.app_error('FORBIDDEN', 'You can only attach photos to your own reports.');
    end if;
    if v_report.reporter_id <> v_uid and v_is_admin then
      perform public.app_error('FORBIDDEN', 'Only the report owner can attach the original photo.');
    end if;
    if v_report.status not in ('pending', 'assigned', 'in_progress') then
      perform public.app_error(
        'INVALID_STATE',
        'This report can no longer accept new photos. Contact the municipal team.'
      );
    end if;
  else
    if not v_is_admin then
      perform public.app_error('FORBIDDEN', 'Only administrators can add resolution photos.');
    end if;
  end if;

  -- Path must match the deterministic object layout exactly.
  if p_storage_path is null
     or p_storage_path <> v_report.reporter_id::text || '/' || v_report.id::text || '/' || p_kind || '.jpg' then
    perform public.app_error('INVALID_IMAGE_PATH', 'The image location is not valid for this report.');
  end if;

  -- Validate what the storage boundary also enforces (defense in depth).
  if coalesce(p_mime_type, '') <> 'image/jpeg' then
    perform public.app_error('INVALID_IMAGE_TYPE', 'Photos must be JPEG images.');
  end if;
  if p_byte_size is null or p_byte_size < 1 or p_byte_size > 5242880 then
    perform public.app_error('INVALID_IMAGE_SIZE', 'The photo is larger than 5 MB. Choose a smaller image.');
  end if;
  if p_width is null or p_height is null or p_width < 1 or p_height < 1
     or p_width > 10000 or p_height > 10000 then
    perform public.app_error('INVALID_IMAGE_DIMENSIONS', 'The photo dimensions are not valid.');
  end if;

  -- Idempotent attach: if this exact image is already attached, do nothing.
  if p_kind = 'before' and v_report.photo_path = p_storage_path then
    return jsonb_build_object('attached', false, 'report', to_jsonb(v_report));
  end if;
  if p_kind = 'after' and v_report.resolution_photo_path = p_storage_path then
    return jsonb_build_object('attached', false, 'report', to_jsonb(v_report));
  end if;

  insert into public.report_images
    (report_id, kind, storage_path, mime_type, byte_size, width, height, owner_id)
  values
    (v_report.id, p_kind, p_storage_path, p_mime_type, p_byte_size, p_width, p_height, v_report.reporter_id)
  on conflict (report_id, kind) do update
    set storage_path = excluded.storage_path,
        mime_type = excluded.mime_type,
        byte_size = excluded.byte_size,
        width = excluded.width,
        height = excluded.height;

  update public.reports
  set photo_path = case when p_kind = 'before' then p_storage_path else photo_path end,
      resolution_photo_path = case when p_kind = 'after' then p_storage_path else resolution_photo_path end,
      version = version + 1
  where id = v_report.id
  returning * into v_report;

  insert into public.report_updates
    (report_id, actor_id, from_status, to_status, message, visibility)
  values
    (v_report.id, v_uid, null, null,
     case when p_kind = 'before' then 'Photograph added to the report.'
          else 'Resolution photograph added.' end,
     'public');

  return jsonb_build_object('attached', true, 'report', to_jsonb(v_report));
end;
$$;

-- ---------------------------------------------------------------------------
-- get_my_reports
-- Server-side pagination for the signed-in citizen's own reports.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_reports(
  p_page integer default 1,
  p_page_size integer default 25,
  p_status text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_size integer := least(greatest(coalesce(p_page_size, 25), 1), 50);
  v_items jsonb;
  v_total integer;
begin
  if v_uid is null then
    perform public.app_error('AUTH_REQUIRED', 'Please sign in to continue.');
  end if;

  if p_status is not null and p_status not in ('pending', 'assigned', 'in_progress', 'resolved', 'rejected') then
    perform public.app_error('INVALID_STATUS', 'Unknown report status filter.');
  end if;

  select count(*)::integer into v_total
  from public.reports r
  where r.reporter_id = v_uid and (p_status is null or r.status = p_status);

  select coalesce(jsonb_agg(item order by item->>'created_at' desc), '[]'::jsonb)
  into v_items
  from (
    select to_jsonb(r) - 'client_request_id' || jsonb_build_object(
             'last_public_update_at', lu.last_public_update_at
           ) as item
    from public.reports r
    left join lateral (
      select max(u.created_at) as last_public_update_at
      from public.report_updates u
      where u.report_id = r.id and u.visibility = 'public'
    ) lu on true
    where r.reporter_id = v_uid
      and (p_status is null or r.status = p_status)
    order by r.created_at desc
    limit v_size offset (v_page - 1) * v_size
  ) page_rows;

  return jsonb_build_object(
    'items', v_items,
    'total', v_total,
    'page', v_page,
    'page_size', v_size
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- get_my_report_detail
-- Caller-owned report only, public timeline only, own review requests, own
-- AI job state. Internal notes are never returned here.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_report_detail(p_report_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_report public.reports;
  v_updates jsonb;
  v_images jsonb;
  v_requests jsonb;
  v_job jsonb;
begin
  if v_uid is null then
    perform public.app_error('AUTH_REQUIRED', 'Please sign in to continue.');
  end if;

  select * into v_report from public.reports where id = p_report_id;
  if not found or v_report.reporter_id <> v_uid then
    perform public.app_error('NOT_FOUND', 'We could not find that report.');
  end if;

  select coalesce(jsonb_agg(to_jsonb(u) order by u.created_at, u.id), '[]'::jsonb)
  into v_updates
  from public.report_updates u
  where u.report_id = v_report.id and u.visibility = 'public';

  select coalesce(jsonb_agg(to_jsonb(i) order by i.kind), '[]'::jsonb)
  into v_images
  from public.report_images i
  where i.report_id = v_report.id;

  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc), '[]'::jsonb)
  into v_requests
  from public.report_review_requests q
  where q.report_id = v_report.id and q.requester_id = v_uid;

  select to_jsonb(j)
  into v_job
  from public.ai_analysis_jobs j
  where j.report_id = v_report.id and j.requested_by = v_uid;

  return jsonb_build_object(
    'report', to_jsonb(v_report) - 'client_request_id',
    'images', v_images,
    'updates', v_updates,
    'review_requests', v_requests,
    'ai_job', v_job
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- citizen_request_review
-- Owner-only "Still not resolved" request on a resolved report. Rate-limited
-- and spam-guarded by the partial unique index (one open request per report
-- per requester).
-- ---------------------------------------------------------------------------
create or replace function public.citizen_request_review(
  p_report_id uuid,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_report public.reports;
  v_reason text;
  v_request public.report_review_requests;
  v_ok boolean;
  v_retry integer;
begin
  if v_uid is null then
    perform public.app_error('AUTH_REQUIRED', 'Please sign in to continue.');
  end if;

  if exists (select 1 from public.profiles where id = v_uid and suspended_at is not null) then
    perform public.app_error('ACCOUNT_SUSPENDED', 'This account cannot submit review requests.');
  end if;

  select * into v_report from public.reports where id = p_report_id;
  if not found or v_report.reporter_id <> v_uid then
    perform public.app_error('NOT_FOUND', 'We could not find that report.');
  end if;

  if v_report.status <> 'resolved' then
    perform public.app_error('INVALID_STATE', 'Only resolved reports can be marked as still not resolved.');
  end if;

  v_reason := nullif(btrim(coalesce(p_reason, '')), '');
  if v_reason is not null and char_length(v_reason) > 500 then
    perform public.app_error('INVALID_REASON', 'The reason is limited to 500 characters.');
  end if;

  select allowed, retry_after_seconds into v_ok, v_retry
  from public.consume_rate_limit('review:' || v_uid::text || ':day', 5, interval '1 day');
  if not v_ok then
    perform public.app_error(
      'RATE_LIMITED',
      'You have submitted the maximum number of review requests for today. Please try again tomorrow.',
      v_retry
    );
  end if;

  begin
    insert into public.report_review_requests (report_id, requester_id, reason)
    values (v_report.id, v_uid, v_reason)
    returning * into v_request;
  exception
    when unique_violation then
      perform public.app_error(
        'DUPLICATE_REQUEST',
        'A review request for this report is already open. The municipal team will look at it.'
      );
  end;

  -- Internal-only timeline entry so admins see the request in context.
  insert into public.report_updates
    (report_id, actor_id, from_status, to_status, message, visibility)
  values
    (v_report.id, v_uid, null, null,
     'Citizen marked this resolved report as still not resolved.', 'internal');

  return jsonb_build_object('request', to_jsonb(v_request));
end;
$$;

-- RPC privileges ---------------------------------------------------------------
revoke all on function public.status_label(text) from public, anon;
grant execute on function public.create_report(uuid, text, text, double precision, double precision, text) to authenticated;
grant execute on function public.attach_report_image(uuid, text, text, text, integer, integer, integer) to authenticated;
grant execute on function public.get_my_reports(integer, integer, text) to authenticated;
grant execute on function public.get_my_report_detail(uuid) to authenticated;
grant execute on function public.citizen_request_review(uuid, text) to authenticated;
