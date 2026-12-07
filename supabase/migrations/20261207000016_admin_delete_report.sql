-- NagarWatch migration 16: administrator report deletion.
--
-- Ordinary administrators and super admins can remove spam, mis-filed,
-- sensitive or test reports. The authorization boundary is the database, not
-- the UI: the RPC is SECURITY DEFINER with a pinned search_path, re-checks a
-- live admin profile, and returns stable error codes. Deletion cascades the
-- report's timeline, image metadata, re-review requests and AI jobs; storage
-- objects are reconciled by the existing orphan-cleanup path afterwards.

create or replace function public.admin_delete_report(p_report_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_report public.reports;
begin
  if v_uid is null then
    perform public.app_error('AUTH_REQUIRED', 'Please sign in to continue.');
  end if;

  -- is_admin() is the real gate: admin or super_admin, never suspended.
  if not public.is_admin() then
    perform public.app_error('FORBIDDEN', 'Administrator access is required.');
  end if;

  select * into v_report from public.reports where id = p_report_id;
  if v_report.id is null then
    perform public.app_error('NOT_FOUND', 'That report no longer exists.');
  end if;

  -- Deleting the report row removes its timeline, image metadata, review
  -- requests and AI jobs through their existing ON DELETE CASCADE constraints.
  delete from public.reports where id = p_report_id;

  return jsonb_build_object('id', p_report_id, 'deleted', true);
end;
$$;

-- RPC privileges: execute only for authenticated users; the function itself
-- rejects non-admins. Anon callers are blocked at the grant layer.
revoke all on function public.admin_delete_report(uuid) from public, anon;
grant execute on function public.admin_delete_report(uuid) to authenticated;