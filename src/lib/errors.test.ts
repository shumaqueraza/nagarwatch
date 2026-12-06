import { describe, expect, it } from 'vitest'
import { AppError, retryAfterText, toAppError } from './errors'
import { reportImagePath } from './image'
import { categoryLabel, isCategoryId } from './categories'

describe('toAppError', () => {
  it('parses the structured app_error JSON raised by database RPCs', () => {
    const err = toAppError({
      message: JSON.stringify({
        code: 'RATE_LIMITED',
        message: 'You have submitted the maximum number of reports for now.',
        retry_after: 600,
        current_version: null,
      }),
    })
    expect(err).toBeInstanceOf(AppError)
    expect(err.code).toBe('RATE_LIMITED')
    expect(err.message).toMatch(/maximum number of reports/)
    expect(err.retryAfterSeconds).toBe(600)
  })

  it('parses version conflicts with the current version', () => {
    const err = toAppError({
      message: JSON.stringify({
        code: 'VERSION_CONFLICT',
        message: 'This report was updated by someone else.',
        retry_after: null,
        current_version: 7,
      }),
    })
    expect(err.code).toBe('VERSION_CONFLICT')
    expect(err.currentVersion).toBe(7)
    expect(err.isVersionConflict).toBe(true)
  })

  it('maps network failures to a recoverable message', () => {
    const err = toAppError(new Error('TypeError: Failed to fetch'))
    expect(err.code).toBe('NETWORK')
    expect(err.message).toMatch(/could not reach the server/)
  })

  it('maps PostgreSQL permission errors to FORBIDDEN', () => {
    expect(toAppError({ code: '42501', message: 'new row violates row-level security policy' }).code).toBe('FORBIDDEN')
    expect(toAppError({ code: '23505', message: 'duplicate key' }).code).toBe('DUPLICATE')
  })

  it('keeps a stable fallback for unknown failures', () => {
    const err = toAppError(new Error('something odd'))
    expect(err.code).toBe('INTERNAL')
    expect(err.message).toMatch(/Something went wrong/)
  })

  it('returns AppError instances untouched', () => {
    const original = new AppError('FORBIDDEN', 'You do not have access.')
    expect(toAppError(original)).toBe(original)
  })
})

describe('retryAfterText', () => {
  it('produces seconds text for short waits', () => {
    expect(retryAfterText(45)).toMatch(/45 seconds/)
  })
  it('produces minutes text for long waits', () => {
    expect(retryAfterText(600)).toMatch(/10 minutes/)
  })
  it('returns null when there is no hint', () => {
    expect(retryAfterText(null)).toBeNull()
    expect(retryAfterText(0)).toBeNull()
  })
})

describe('reportImagePath', () => {
  it('matches the deterministic private object layout', () => {
    expect(reportImagePath('u1', 'r1', 'before')).toBe('u1/r1/before.jpg')
    expect(reportImagePath('u1', 'r1', 'after')).toBe('u1/r1/after.jpg')
  })
})

describe('category helpers', () => {
  it('maps ids to authored labels', () => {
    expect(categoryLabel('overflowing_bin')).toBe('Overflowing bin')
    expect(categoryLabel('other')).toBe('Other')
  })
  it('guards unknown ids', () => {
    expect(categoryLabel(null)).toBe('Uncategorized')
    expect(categoryLabel('zzz')).toBe('zzz')
    expect(isCategoryId('blocked_drain')).toBe(true)
    expect(isCategoryId('drain')).toBe(false)
  })
})
