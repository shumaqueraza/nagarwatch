import { describe, expect, it } from 'vitest'
import { ALLOWED_TRANSITIONS, canTransition, isStatusId, STATUS_LABELS, statusLabel, statusTone } from './status'
import { STATUS_IDS } from './types'

describe('status transition rules (mirror of the database map)', () => {
  it('new reports start pending', () => {
    // enforced by DB default; here we assert the label exists
    expect(STATUS_LABELS.pending).toBe('Pending review')
  })

  it('allows pending -> assigned, in_progress, rejected', () => {
    expect(canTransition('pending', 'assigned')).toBe(true)
    expect(canTransition('pending', 'in_progress')).toBe(true)
    expect(canTransition('pending', 'rejected')).toBe(true)
    expect(canTransition('pending', 'resolved')).toBe(false)
  })

  it('allows assigned -> in_progress and back to pending', () => {
    expect(canTransition('assigned', 'in_progress')).toBe(true)
    expect(canTransition('assigned', 'pending')).toBe(true)
    expect(canTransition('assigned', 'resolved')).toBe(false)
    expect(canTransition('assigned', 'rejected')).toBe(false)
  })

  it('allows in_progress -> resolved and assigned only', () => {
    expect(canTransition('in_progress', 'resolved')).toBe(true)
    expect(canTransition('in_progress', 'assigned')).toBe(true)
    expect(canTransition('in_progress', 'rejected')).toBe(false)
    expect(canTransition('in_progress', 'pending')).toBe(false)
  })

  it('allows resolved -> in_progress only after review (reopen)', () => {
    expect(canTransition('resolved', 'in_progress')).toBe(true)
    expect(canTransition('resolved', 'pending')).toBe(false)
    expect(canTransition('resolved', 'rejected')).toBe(false)
  })

  it('makes rejected terminal', () => {
    for (const to of STATUS_IDS) {
      expect(canTransition('rejected', to)).toBe(false)
    }
  })

  it('covers every status in the transition map', () => {
    for (const status of STATUS_IDS) {
      expect(Array.isArray(ALLOWED_TRANSITIONS[status])).toBe(true)
    }
  })
})

describe('status presentation', () => {
  it('has a readable label for every status (never color alone)', () => {
    expect(STATUS_LABELS.pending).toBe('Pending review')
    expect(STATUS_LABELS.assigned).toBe('Assigned')
    expect(STATUS_LABELS.in_progress).toBe('In progress')
    expect(STATUS_LABELS.resolved).toBe('Resolved')
    expect(STATUS_LABELS.rejected).toBe('Rejected')
  })

  it('provides a tone class for every status', () => {
    for (const status of STATUS_IDS) {
      expect(statusTone(status)).not.toBe('tone-pending-fallback')
      expect(statusTone(status)).toMatch(/^tone-/)
    }
  })

  it('falls back safely for unknown statuses', () => {
    expect(statusLabel(null)).toBe('Unknown')
    expect(statusLabel('weird')).toBe('weird')
    expect(isStatusId('pending')).toBe(true)
    expect(isStatusId('weird')).toBe(false)
  })
})
