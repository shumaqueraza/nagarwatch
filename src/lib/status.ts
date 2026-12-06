import type { StatusId } from './types'

/**
 * Status display labels and colors. Status is always conveyed by readable
 * text plus a color class - never by color alone.
 *
 * ALLOWED_TRANSITIONS mirrors the authoritative transition map enforced by
 * admin_update_report in the database. It is used only to decide which
 * action buttons to show; the database remains the single source of truth.
 */
export const STATUS_LABELS: Record<StatusId, string> = {
  pending: 'Pending review',
  assigned: 'Assigned',
  in_progress: 'In progress',
  resolved: 'Resolved',
  rejected: 'Rejected',
}

export const STATUS_TONES: Record<StatusId, string> = {
  pending: 'tone-pending',
  assigned: 'tone-assigned',
  in_progress: 'tone-inprogress',
  resolved: 'tone-resolved',
  rejected: 'tone-rejected',
}

export const ALLOWED_TRANSITIONS: Record<StatusId, readonly StatusId[]> = {
  pending: ['assigned', 'in_progress', 'rejected'],
  assigned: ['in_progress', 'pending'],
  in_progress: ['resolved', 'assigned'],
  resolved: ['in_progress'],
  rejected: [],
}

export function statusLabel(status: string | null | undefined): string {
  if (!status) return 'Unknown'
  return STATUS_LABELS[status as StatusId] ?? status
}

export function statusTone(status: string | null | undefined): string {
  return STATUS_TONES[(status ?? '') as StatusId] ?? 'tone-pending'
}

export function canTransition(from: StatusId, to: StatusId): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false
}

export function isStatusId(value: unknown): value is StatusId {
  return typeof value === 'string' && value in STATUS_LABELS
}
