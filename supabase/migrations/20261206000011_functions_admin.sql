-- NagarWatch migration 11: administrator RPCs.
-- Every function re-checks public.is_admin() in the database. Admin routes in
-- the UI are convenience only - these RPCs are the real authorization layer.

-- ---------------------------------------------------------------------------
-- admin_list_reports: paginated, filterable queue with server-side search.
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_reports(
  p_page integer default 1,
  p_page_size integer default 25,
  p_status text default null,
  p_category text default null,
  p_severity text default null,
  p_search text default null,
  p_date_from timestamptz default null,
  p_date_to timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_page integer := greatest(coalesce(p_page, 1), 1);
  v_size integer := least(greatest(coalesce(p_page_size, 25), 1), 50);
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
  v_items jsonb;
  v_total integer;
begin
  if auth.uid() is null or not public.is_admin() then
    perform public.app_error('FORBIDDEN', 'Administrator access is required.');
  end if;

  if p_status is not null and p_status not in ('pending', 'assigned', 'in_progress', 'resolved', 'rejected') then
    perform public.app_error('INVALID_STATUS', 'Unknown status filter.');
  end if;
  if p_category is not null and p_category not in (
    'overflowing_bin', 'illegal_dumping', 'uncollected_waste',
    'open_burning', 'blocked_drain', 'other'
  ) then
    perform public.app_error('INVALID_CATEGORY', 'Unknown category filter.');
  end if;
  if p_severity is not null and p_severity not in ('low', 'medium', 'high') then
    perform public.app_error('INVALID_SEVERITY', 'Unknown severity filter.');
  end if;

  select count(*)::integer into v_total
  from public.reports r
  where (p_status is null or r.status = p_status)
    and (p_category is null or r.category = p_category)
    and (p_severity is null or r.severity = p_severity)
    and (p_date_from is null or r.created_at >= p_date_from)
    and (p_date_to is null or r.created_at < p_date_to)
    and (
      v_search is null
      or r.id::text ilike '%' || v_search || '%'
      or r.category ilike '%' || v_search || '%'
      or coalesce(r.description, '') ilike '%' || v_search || '%'
      or coalesce(r.landmark, '') ilike '%' || v_search || '%'
      or coalesce(r.assigned_team, '') ilike '%' || v_search || '%'
    );

  select coalesce(jsonb_agg(item order by item->>'created_at' desc), '[]'::jsonb)
  into v_items
  from (
    select to_jsonb(r) - 'client_request_id' as item
    from public.reports r
    where (p_status is null or r.status = p_status)
      and (p_category is null or r.category = p_category)
      and (p_severity is null or r.severity = p_severity)
      and (p_date_from is null or r.created_at >= p_date_from)
      and (p_date_to is null or r.created_at < p_date_to)
      and (
        v_search is null
        or r.id::text ilike '%' || v_search || '%'
        or r.category ilike '%' || v_search || '%'
        or coalesce(r.description, '') ilike '%' || v_search || '%'
        or coalesce(r.landmark, '') ilike '%' || v_search || '%'
        or coalesce(r.assigned_team, '') ilike '%' || v_search || '%'
      )
    order by r.created_at desc
    limit v_size offset (v_page - 1) * v_size
  ) page_rows;

  return jsonb_build_object('items', v_items, 'total', v_total, 'page', v_page, 'page_size', v_size);
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_get_report: full detail including internal notes, AI suggestions and
-- image metadata. Reporter e-mail and account details are never included.
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_report(p_report_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_report public.reports;
  v_reporter_name text;
  v_updates jsonb;
  v_images jsonb;
  v_requests jsonb;
  v_job jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    perform public.app_error('FORBIDDEN', 'Administrator access is required.');
  end if;

  select * into v_report from public.reports where id = p_report_id;
  if not found then
    perform public.app_error('NOT_FOUND', 'We could not find that report.');
  end if;

  select p.display_name into v_reporter_name
  from public.profiles p where p.id = v_report.reporter_id;

  select coalesce(jsonb_agg(to_jsonb(u) order by u.created_at, u.id), '[]'::jsonb)
  into v_updates
  from public.report_updates u
  where u.report_id = v_report.id;

  select coalesce(jsonb_agg(to_jsonb(i) order by i.kind), '[]'::jsonb)
  into v_images
  from public.report_images i
  where i.report_id = v_report.id;

  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at desc), '[]'::jsonb)
  into v_requests
  from public.report_review_requests q
  where q.report_id = v_report.id;

  select to_jsonb(j) into v_job
  from public.ai_analysis_jobs j
  where j.report_id = v_report.id;

  return jsonb_build_object(
    'report', to_jsonb(v_report) - 'client_request_id'
      || jsonb_build_object('reporter_display_name', v_reporter_name),
    'images', v_images,
    'updates', v_updates,
    'review_requests', v_requests,
    'ai_job', v_job
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_update_report
-- One atomic, version-checked mutation for category / severity / team /
-- status transitions / public update / internal note / resolution evidence.
-- Raises VERSION_CONFLICT when another admin changed the report first.
-- ---------------------------------------------------------------------------
create or replace function public.admin_update_report(
  p_report_id uuid,
  p_expected_version integer,
  p_category text default null,
  p_severity text default null,
  p_assigned_team text default null,
  p_new_status text default null,
  p_message text default null,
  p_internal_note text default null,
  p_rejection_reason text default null,
  p_resolution_note text default null,
  p_resolution_photo_path text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_current public.reports;
  v_updated public.reports;
  v_allowed text[];
  v_from text;
  v_to text;
  v_team text;
  v_timeline_message text;
  v_timeline_needed boolean := false;
  v_status_changed boolean := false;
begin
  if v_uid is null or not public.is_admin() then
    perform public.app_error('FORBIDDEN', 'Administrator access is required.');
  end if;

  -- Input validation --------------------------------------------------------
  if p_category is not null and p_category not in (
    'overflowing_bin', 'illegal_dumping', 'uncollected_waste',
    'open_burning', 'blocked_drain', 'other'
  ) then
    perform public.app_error('INVALID_CATEGORY', 'Choose a valid category.');
  end if;

  if p_severity is not null and p_severity not in ('low', 'medium', 'high') then
    perform public.app_error('INVALID_SEVERITY', 'Severity must be low, medium or high.');
  end if;

  if p_assigned_team is not null
     and char_length(btrim(p_assigned_team)) not between 1 and 80 then
    perform public.app_error('INVALID_ASSIGNED_TEAM', 'The team name is limited to 80 characters.');
  end if;

  if p_message is not null and char_length(btrim(p_message)) > 1000 then
    perform public.app_error('INVALID_MESSAGE', 'Updates are limited to 1000 characters.');
  end if;

  if p_internal_note is not null
     and char_length(btrim(p_internal_note)) not between 1 and 1000 then
    perform public.app_error('INVALID_NOTE', 'Notes are limited to 1000 characters.');
  end if;

  if p_rejection_reason is not null
     and char_length(btrim(p_rejection_reason)) not between 1 and 500 then
    perform public.app_error('INVALID_REJECTION_REASON', 'The rejection reason is limited to 500 characters.');
  end if;

  if p_resolution_note is not null
     and char_length(btrim(p_resolution_note)) not between 1 and 1000 then
    perform public.app_error('INVALID_RESOLUTION_NOTE', 'The resolution note is limited to 1000 characters.');
  end if;

  -- Lock the row and check optimistic concurrency ---------------------------
  select * into v_current from public.reports where id = p_report_id for update;
  if not found then
    perform public.app_error('NOT_FOUND', 'We could not find that report.');
  end if;

  if v_current.version <> p_expected_version then
    perform public.app_error(
      'VERSION_CONFLICT',
      'This report was updated by someone else while you were editing. Reload to review the latest version.',
      null,
      v_current.version
    );
  end if;

  if p_resolution_photo_path is not null
     and p_resolution_photo_path <> v_current.reporter_id::text || '/' || v_current.id::text || '/after.jpg' then
    perform public.app_error('INVALID_IMAGE_PATH', 'The resolution photo location is not valid for this report.');
  end if;

  -- Status transition validation --------------------------------------------
  v_from := v_current.status;
  v_to := coalesce(p_new_status, v_from);
  v_status_changed := p_new_status is not null and p_new_status <> v_from;

  if v_status_changed then
    v_allowed := case v_from
      when 'pending' then array['assigned', 'in_progress', 'rejected']
      when 'assigned' then array['in_progress', 'pending']
      when 'in_progress' then array['resolved', 'assigned']
      when 'resolved' then array['in_progress']
      else array[]::text[]
    end;

    if not (v_to = any (v_allowed)) then
      perform public.app_error(
        'INVALID_TRANSITION',
        'A report that is ' || public.status_label(v_from) ||
        ' cannot be moved to ' || public.status_label(v_to) || '.'
      );
    end if;

    -- Required transition data (Part E of the PRD).
    if v_to = 'rejected' and (p_rejection_reason is null or btrim(p_rejection_reason) = '') then
      perform public.app_error('INVALID_REJECTION_REASON', 'Add a rejection reason before rejecting.');
    end if;

    if v_to = 'resolved' and (p_resolution_note is null or btrim(p_resolution_note) = '') then
      perform public.app_error('INVALID_RESOLUTION_NOTE', 'Add a resolution note describing what was done.');
    end if;

    if v_to = 'assigned' and p_assigned_team is null and v_current.assigned_team is null then
      perform public.app_error('INVALID_ASSIGNED_TEAM', 'Enter the assigned team before moving to Assigned.');
    end if;

    -- Reopening a resolved report requires a written justification.
    if v_from = 'resolved' and v_to = 'in_progress'
       and (p_message is null or btrim(p_message) = '') then
      perform public.app_error(
        'INVALID_REOPEN_JUSTIFICATION',
        'Add a short justification for reopening this report.'
      );
    end if;
  end if;

  -- Compute new field values --------------------------------------------------
  v_team := case
    when v_to = 'pending' then null  -- assignment withdrawn
    when p_assigned_team is not null then btrim(p_assigned_team)
    else v_current.assigned_team
  end;

  -- Detect a completely empty call.
  if not v_status_changed
     and (p_category is null or p_category = v_current.category)
     and (p_severity is null or p_severity = v_current.severity)
     and (p_assigned_team is null or btrim(p_assigned_team) = coalesce(v_current.assigned_team, ''))
     and p_resolution_photo_path is null
     and p_internal_note is null
     and (p_message is null or btrim(p_message) = '')
     and not (v_from = 'resolved' and v_to = 'in_progress')
  then
    perform public.app_error('INVALID_UPDATE', 'No changes were provided.');
  end if;

  -- Apply the update -----------------------------------------------------------
  update public.reports
  set category = coalesce(p_category, category),
      severity = coalesce(p_severity, severity),
      assigned_team = v_team,
      status = v_to,
      rejection_reason = case when v_to = 'rejected' then btrim(p_rejection_reason) else rejection_reason end,
      resolution_note = case when v_to = 'resolved' then btrim(p_resolution_note) else resolution_note end,
      resolution_photo_path = coalesce(p_resolution_photo_path, resolution_photo_path),
      version = version + 1
  where id = v_current.id
  returning * into v_updated;

  -- Public timeline message ----------------------------------------------------
  if v_status_changed then
    if p_message is not null and btrim(p_message) <> '' then
      v_timeline_message := btrim(p_message);
    else
      v_timeline_message := 'Status updated to ' || public.status_label(v_to) || '.';
    end if;
    v_timeline_needed := true;
  elsif p_assigned_team is not null and btrim(p_assigned_team) <> coalesce(v_current.assigned_team, '') then
    v_timeline_message := 'Assigned team updated.';
    v_timeline_needed := true;
  elsif p_category is not null and p_category <> v_current.category then
    v_timeline_message := 'Category updated after review.';
    v_timeline_needed := true;
  elsif p_severity is not null and p_severity <> coalesce(v_current.severity, '') then
    v_timeline_message := 'Priority level updated.';
    v_timeline_needed := true;
  elsif p_message is not null and btrim(p_message) <> '' then
    v_timeline_message := btrim(p_message);
    v_timeline_needed := true;
  end if;

  if v_timeline_needed then
    insert into public.report_updates
      (report_id, actor_id, from_status, to_status, message, visibility)
    values
      (v_current.id, v_uid, case when v_status_changed then v_from end,
       case when v_status_changed then v_to end, v_timeline_message, 'public');
  end if;

  if p_internal_note is not null then
    insert into public.report_updates
      (report_id, actor_id, from_status, to_status, message, visibility)
    values
      (v_current.id, v_uid, null, null, btrim(p_internal_note), 'internal');
  end if;

  return jsonb_build_object('report', to_jsonb(v_updated) - 'client_request_id');
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_review_request
-- Acknowledge / dismiss a citizen "still not resolved" request, or reopen
-- the report to In progress with a required justification.
-- ---------------------------------------------------------------------------
create or replace function public.admin_review_request(
  p_request_id uuid,
  p_decision text,
  p_reopen_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_request public.report_review_requests;
  v_report public.reports;
begin
  if v_uid is null or not public.is_admin() then
    perform public.app_error('FORBIDDEN', 'Administrator access is required.');
  end if;

  if p_decision not in ('reviewed', 'dismissed', 'reopen') then
    perform public.app_error('INVALID_REQUEST', 'Unknown review decision.');
  end if;

  select * into v_request from public.report_review_requests where id = p_request_id for update;
  if not found then
    perform public.app_error('NOT_FOUND', 'We could not find that review request.');
  end if;

  if v_request.status <> 'open' then
    perform public.app_error('INVALID_STATE', 'This review request has already been handled.');
  end if;

  select * into v_report from public.reports where id = v_request.report_id for update;

  if p_decision = 'reopen' then
    if v_report.status <> 'resolved' then
      perform public.app_error('INVALID_STATE', 'Only resolved reports can be reopened.');
    end if;
    if p_reopen_message is null or btrim(p_reopen_message) = '' then
      perform public.app_error(
        'INVALID_REOPEN_JUSTIFICATION',
        'Add a short justification for reopening this report.'
      );
    end if;

    update public.reports
    set status = 'in_progress', version = version + 1
    where id = v_report.id
    returning * into v_report;

    insert into public.report_updates
      (report_id, actor_id, from_status, to_status, message, visibility)
    values
      (v_report.id, v_uid, 'resolved', 'in_progress', btrim(p_reopen_message), 'public');
  end if;

  update public.report_review_requests
  set status = case when p_decision = 'reopen' then 'reviewed' else p_decision end,
      reviewed_at = now(),
      reviewed_by = v_uid
  where id = v_request.id
  returning * into v_request;

  if p_decision <> 'reopen' then
    insert into public.report_updates
      (report_id, actor_id, from_status, to_status, message, visibility)
    values
      (v_request.report_id, v_uid, null, null,
       case when p_decision = 'reviewed'
            then 'The citizen''s re-review request was acknowledged.'
            else 'The citizen''s re-review request was dismissed.' end,
       'internal');
  end if;

  return jsonb_build_object(
    'request', to_jsonb(v_request),
    'report', to_jsonb(v_report) - 'client_request_id'
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_get_map_reports: minimal coordinate/report data for the incident map.
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_map_reports(
  p_status text default null,
  p_category text default null,
  p_severity text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_items jsonb;
begin
  if auth.uid() is null or not public.is_admin() then
    perform public.app_error('FORBIDDEN', 'Administrator access is required.');
  end if;

  if p_status is not null and p_status not in ('pending', 'assigned', 'in_progress', 'resolved', 'rejected') then
    perform public.app_error('INVALID_STATUS', 'Unknown status filter.');
  end if;

  select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at desc), '[]'::jsonb)
  into v_items
  from (
    select r.id, r.category, r.status, r.severity, r.latitude, r.longitude,
           r.landmark, r.assigned_team, r.created_at
    from public.reports r
    where (p_status is null or r.status = p_status)
      and (p_category is null or r.category = p_category)
      and (p_severity is null or r.severity = p_severity)
    order by r.created_at desc
    limit 2000
  ) m;

  return v_items;
end;
$$;

-- ---------------------------------------------------------------------------
-- admin_get_overview: real database-derived counts and working lists only.
-- ---------------------------------------------------------------------------
create or replace function public.admin_get_overview()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_counts jsonb;
  v_awaiting jsonb;
  v_recent jsonb;
  v_prioritized jsonb;
  v_requests jsonb;
  v_requests_total integer;
begin
  if auth.uid() is null or not public.is_admin() then
    perform public.app_error('FORBIDDEN', 'Administrator access is required.');
  end if;

  select jsonb_build_object(
    'total', count(*),
    'pending', count(*) filter (where status = 'pending'),
    'assigned', count(*) filter (where status = 'assigned'),
    'in_progress', count(*) filter (where status = 'in_progress'),
    'resolved', count(*) filter (where status = 'resolved'),
    'rejected', count(*) filter (where status = 'rejected')
  ) into v_counts from public.reports;

  select coalesce(jsonb_agg(to_jsonb(r) - 'client_request_id' order by r.created_at), '[]'::jsonb)
  into v_awaiting
  from (select * from public.reports where status = 'pending' order by created_at limit 8) r;

  select coalesce(jsonb_agg(to_jsonb(r) - 'client_request_id' order by r.updated_at desc), '[]'::jsonb)
  into v_recent
  from (select * from public.reports order by updated_at desc limit 8) r;

  select coalesce(jsonb_agg(to_jsonb(r) - 'client_request_id' order by r.created_at desc), '[]'::jsonb)
  into v_prioritized
  from (
    select * from public.reports
    where severity = 'high' and status in ('pending', 'assigned', 'in_progress')
    order by created_at desc limit 8
  ) r;

  select coalesce(jsonb_agg(to_jsonb(q) order by q.created_at), '[]'::jsonb),
         count(*)::integer
  into v_requests, v_requests_total
  from (
    select q.id, q.report_id, q.requester_id, q.reason, q.status, q.created_at
    from public.report_review_requests q
    where q.status = 'open'
    order by q.created_at
    limit 8
  ) q;

  return jsonb_build_object(
    'counts', v_counts,
    'awaiting_review', v_awaiting,
    'recently_updated', v_recent,
    'prioritized', v_prioritized,
    'open_review_requests', v_requests,
    'open_review_requests_total', v_requests_total
  );
end;
$$;

-- RPC privileges ---------------------------------------------------------------
revoke all on function public.admin_list_reports(integer, integer, text, text, text, text, timestamptz, timestamptz) from public, anon;
revoke all on function public.admin_get_report(uuid) from public, anon;
revoke all on function public.admin_update_report(uuid, integer, text, text, text, text, text, text, text, text, text) from public, anon;
revoke all on function public.admin_review_request(uuid, text, text) from public, anon;
revoke all on function public.admin_get_map_reports(text, text, text) from public, anon;
revoke all on function public.admin_get_overview() from public, anon;

grant execute on function
  public.admin_list_reports(integer, integer, text, text, text, text, timestamptz, timestamptz),
  public.admin_get_report(uuid),
  public.admin_update_report(uuid, integer, text, text, text, text, text, text, text, text, text),
  public.admin_review_request(uuid, text, text),
  public.admin_get_map_reports(text, text, text),
  public.admin_get_overview()
to authenticated;
