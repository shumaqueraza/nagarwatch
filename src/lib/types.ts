/** Machine identifiers shared with the database migrations. */

export const CATEGORY_IDS = [
  'overflowing_bin',
  'illegal_dumping',
  'uncollected_waste',
  'open_burning',
  'blocked_drain',
  'other',
] as const

export type CategoryId = (typeof CATEGORY_IDS)[number]

export const STATUS_IDS = ['pending', 'assigned', 'in_progress', 'resolved', 'rejected'] as const
export type StatusId = (typeof STATUS_IDS)[number]

export type SeverityId = 'low' | 'medium' | 'high'
export type Role = 'citizen' | 'admin' | 'super_admin'

export interface Profile {
  id: string
  display_name: string
  role: Role
  suspended_at: string | null
  created_at: string
  updated_at: string
}

export interface Report {
  id: string
  reporter_id: string
  category: CategoryId
  description: string | null
  latitude: number
  longitude: number
  landmark: string | null
  status: StatusId
  severity: SeverityId | null
  assigned_team: string | null
  photo_path: string | null
  resolution_photo_path: string | null
  resolution_note: string | null
  rejection_reason: string | null
  ai_category: CategoryId | null
  ai_severity: SeverityId | null
  ai_description: string | null
  ai_processed_at: string | null
  ai_consent_at: string | null
  version: number
  created_at: string
  updated_at: string
}

export interface ReportListItem extends Omit<Report, 'client_request_id'> {
  last_public_update_at: string | null
}

export interface ReportImage {
  id: string
  report_id: string
  kind: 'before' | 'after'
  storage_path: string
  mime_type: string
  byte_size: number
  width: number
  height: number
  owner_id: string
  created_at: string
}

export interface ReportUpdate {
  id: string
  report_id: string
  actor_id: string | null
  from_status: StatusId | null
  to_status: StatusId | null
  message: string
  visibility: 'public' | 'internal'
  created_at: string
}

export interface ReviewRequest {
  id: string
  report_id: string
  requester_id: string
  reason: string | null
  status: 'open' | 'reviewed' | 'dismissed'
  created_at: string
  reviewed_at: string | null
  reviewed_by: string | null
}

export interface AiJob {
  id: string
  report_id: string
  requested_by: string
  status: 'pending' | 'processing' | 'completed' | 'failed'
  attempts: number
  lease_expires_at: string | null
  result: AiSuggestionRecord | null
  error_code: string | null
  created_at: string
  updated_at: string
}

export interface AiSuggestionRecord {
  is_waste_related?: boolean
  category?: string
  severity?: string
  description?: string
}

export interface MyReportDetail {
  report: Report
  images: ReportImage[]
  updates: ReportUpdate[]
  review_requests: ReviewRequest[]
  ai_job: AiJob | null
}

export interface AdminReportDetail extends MyReportDetail {
  report: Report & { reporter_display_name: string | null }
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

export interface AdminOverview {
  counts: {
    total: number
    pending: number
    assigned: number
    in_progress: number
    resolved: number
    rejected: number
  }
  awaiting_review: Report[]
  recently_updated: Report[]
  prioritized: Report[]
  open_review_requests: Array<Pick<ReviewRequest, 'id' | 'report_id' | 'reason' | 'status' | 'created_at'>>
  open_review_requests_total: number
}

export interface MapReport {
  id: string
  category: CategoryId
  status: StatusId
  severity: SeverityId | null
  latitude: number
  longitude: number
  landmark: string | null
  assigned_team: string | null
  created_at: string
}
