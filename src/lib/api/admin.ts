import { supabase } from '../supabase'
import { toAppError } from '../errors'
import type { AdminOverview, AdminReportDetail, MapReport, Paginated, ReportListItem, StatusId, SeverityId, CategoryId } from '../types'

/**
 * Administrator data operations. Every RPC re-checks admin rights in the
 * database; the admin UI is convenience, not the security boundary.
 */

export interface AdminListParams {
  page: number
  pageSize: number
  status: StatusId | null
  category: CategoryId | null
  severity: SeverityId | null
  search: string | null
  dateFrom: string | null // ISO timestamp
  dateTo: string | null
}

export async function adminListReports(params: AdminListParams): Promise<Paginated<ReportListItem>> {
  const { data, error } = await supabase.rpc('admin_list_reports', {
    p_page: params.page,
    p_page_size: params.pageSize,
    p_status: params.status,
    p_category: params.category,
    p_severity: params.severity,
    p_search: params.search,
    p_date_from: params.dateFrom,
    p_date_to: params.dateTo,
  })
  if (error) throw toAppError(error)
  return data as Paginated<ReportListItem>
}

export async function adminGetReport(reportId: string): Promise<AdminReportDetail> {
  const { data, error } = await supabase.rpc('admin_get_report', { p_report_id: reportId })
  if (error) throw toAppError(error)
  return data as AdminReportDetail
}

export interface AdminUpdateInput {
  reportId: string
  expectedVersion: number
  category?: CategoryId | null
  severity?: SeverityId | null
  assignedTeam?: string | null
  newStatus?: StatusId | null
  message?: string | null
  internalNote?: string | null
  rejectionReason?: string | null
  resolutionNote?: string | null
  resolutionPhotoPath?: string | null
}

export async function adminUpdateReport(input: AdminUpdateInput): Promise<ReportListItem> {
  const { data, error } = await supabase.rpc('admin_update_report', {
    p_report_id: input.reportId,
    p_expected_version: input.expectedVersion,
    p_category: input.category ?? null,
    p_severity: input.severity ?? null,
    p_assigned_team: input.assignedTeam ?? null,
    p_new_status: input.newStatus ?? null,
    p_message: input.message ?? null,
    p_internal_note: input.internalNote ?? null,
    p_rejection_reason: input.rejectionReason ?? null,
    p_resolution_note: input.resolutionNote ?? null,
    p_resolution_photo_path: input.resolutionPhotoPath ?? null,
  })
  if (error) throw toAppError(error)
  return (data as { report: ReportListItem }).report
}

export async function adminReviewRequest(
  requestId: string,
  decision: 'reviewed' | 'dismissed' | 'reopen',
  reopenMessage: string | null,
): Promise<void> {
  const { error } = await supabase.rpc('admin_review_request', {
    p_request_id: requestId,
    p_decision: decision,
    p_reopen_message: reopenMessage,
  })
  if (error) throw toAppError(error)
}

export async function adminGetMapReports(
  status: StatusId | null,
  category: CategoryId | null,
  severity: SeverityId | null,
): Promise<MapReport[]> {
  const { data, error } = await supabase.rpc('admin_get_map_reports', {
    p_status: status,
    p_category: category,
    p_severity: severity,
  })
  if (error) throw toAppError(error)
  return (data ?? []) as MapReport[]
}

export async function adminGetOverview(): Promise<AdminOverview> {
  const { data, error } = await supabase.rpc('admin_get_overview')
  if (error) throw toAppError(error)
  return data as AdminOverview
}

export interface AdminRoleEntry {
  email: string
  display_name: string | null
  role: 'admin' | 'super_admin'
  suspended: boolean
}

export interface RoleChangeResult {
  email: string
  role: 'citizen' | 'admin'
  changed: boolean
}

/** Current administrators. The RPC re-checks admin rights in the database. */
export async function adminListUserRoles(): Promise<AdminRoleEntry[]> {
  const { data, error } = await supabase.rpc('admin_list_user_roles')
  if (error) throw toAppError(error)
  return (data ?? []) as AdminRoleEntry[]
}

/** Promote or demote an account by email. Server-side only: a super admin must call this; super admin accounts themselves are immutable here. */
export async function adminSetUserRole(
  email: string,
  targetRole: 'citizen' | 'admin',
): Promise<RoleChangeResult> {
  const { data, error } = await supabase.rpc('admin_set_user_role', {
    p_email: email,
    p_target_role: targetRole,
  })
  if (error) throw toAppError(error)
  return data as RoleChangeResult
}

/**
 * Permanently delete a report and its cascading metadata (timeline, images,
 * review requests, AI jobs). Re-checks admin rights in the database. Storage
 * objects are handled by the existing orphan cleanup path, not here.
 */
export async function adminDeleteReport(reportId: string): Promise<{ id: string; deleted: true }> {
  const { data, error } = await supabase.rpc('admin_delete_report', { p_report_id: reportId })
  if (error) throw toAppError(error)
  return data as { id: string; deleted: true }
}

/** Distinct team names from history, used as datalist suggestions. */
export async function adminTeamSuggestions(): Promise<string[]> {
  const { data, error } = await supabase
    .from('reports')
    .select('assigned_team')
    .not('assigned_team', 'is', null)
    .limit(500)
  if (error) throw toAppError(error)
  return [...new Set((data ?? []).map((r) => r.assigned_team as string).filter(Boolean))].slice(0, 20)
}
