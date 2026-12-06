import { supabase } from '../supabase'
import { toAppError } from '../errors'
import type { MyReportDetail, Paginated, Report, ReportListItem, StatusId } from '../types'

/**
 * Citizen-facing data operations. Writes go exclusively through database
 * RPCs (create_report / attach_report_image / citizen_request_review) so the
 * business rules are enforced server-side. Reads are paginated RPCs guarded
 * by RLS.
 */

/** One stable idempotency key per logical submission, reused across retries. */
const SUBMISSION_KEY = 'nagarwatch.submission.client_request_id'

export function getOrCreateSubmissionKey(): string {
  const existing = sessionStorage.getItem(SUBMISSION_KEY)
  if (existing) return existing
  const fresh = crypto.randomUUID()
  sessionStorage.setItem(SUBMISSION_KEY, fresh)
  return fresh
}

export function clearSubmissionKey(): void {
  sessionStorage.removeItem(SUBMISSION_KEY)
}

export interface CreateReportInput {
  category: string
  description: string | null
  latitude: number
  longitude: number
  landmark: string | null
}

export interface CreateReportResult {
  created: boolean
  report: Report
  similarRecentCount: number | null
}

export async function createReport(input: CreateReportInput): Promise<CreateReportResult> {
  const clientRequestId = getOrCreateSubmissionKey()
  const { data, error } = await supabase.rpc('create_report', {
    p_client_request_id: clientRequestId,
    p_category: input.category,
    p_description: input.description,
    p_latitude: input.latitude,
    p_longitude: input.longitude,
    p_landmark: input.landmark,
  })
  if (error) throw toAppError(error)
  const payload = data as {
    created: boolean
    report: Report
    similar_recent_count: number | null
  }
  return {
    created: payload.created,
    report: payload.report,
    similarRecentCount: payload.similar_recent_count ?? null,
  }
}

export interface AttachImageInput {
  reportId: string
  kind: 'before' | 'after'
  storagePath: string
  mimeType: string
  byteSize: number
  width: number
  height: number
}

export async function attachReportImage(input: AttachImageInput): Promise<void> {
  const { error } = await supabase.rpc('attach_report_image', {
    p_report_id: input.reportId,
    p_kind: input.kind,
    p_storage_path: input.storagePath,
    p_mime_type: input.mimeType,
    p_byte_size: input.byteSize,
    p_width: input.width,
    p_height: input.height,
  })
  if (error) throw toAppError(error)
}

/** Upload the processed JPEG to the private bucket. Idempotent via upsert. */
export async function uploadReportImage(
  storagePath: string,
  blob: Blob,
): Promise<void> {
  const { error } = await supabase.storage
    .from('report-images')
    .upload(storagePath, blob, { contentType: 'image/jpeg', upsert: true })
  if (error) throw toAppError(error)
}

export async function getMyReports(page: number, pageSize: number, status: StatusId | null): Promise<Paginated<ReportListItem>> {
  const { data, error } = await supabase.rpc('get_my_reports', {
    p_page: page,
    p_page_size: pageSize,
    p_status: status,
  })
  if (error) throw toAppError(error)
  return data as Paginated<ReportListItem>
}

export async function getMyReportDetail(reportId: string): Promise<MyReportDetail> {
  const { data, error } = await supabase.rpc('get_my_report_detail', { p_report_id: reportId })
  if (error) throw toAppError(error)
  return data as MyReportDetail
}

export async function requestReview(reportId: string, reason: string | null): Promise<void> {
  const { error } = await supabase.rpc('citizen_request_review', {
    p_report_id: reportId,
    p_reason: reason,
  })
  if (error) throw toAppError(error)
}
