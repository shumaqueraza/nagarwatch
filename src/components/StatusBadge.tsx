import type { StatusId } from '../lib/types'
import { statusLabel, statusTone } from '../lib/status'

/**
 * Status is always shown as readable text with a tone color - never color
 * alone (WCAG 2.2).
 */
export function StatusBadge({ status }: { status: StatusId }) {
  return <span className={`badge ${statusTone(status)}`}>{statusLabel(status)}</span>
}
