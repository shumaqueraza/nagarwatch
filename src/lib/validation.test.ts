import { describe, expect, it } from 'vitest'
import {
  authErrorMessage,
  validateDisplayName,
  validateEmail,
  validatePassword,
  validatePhotoFile,
  validateReportDraft,
} from './validation'

const validDraft = {
  category: 'overflowing_bin',
  latitude: 12.9716,
  longitude: 77.5946,
  description: 'Bin overflowing near the bus stop.',
  landmark: 'Opposite the bus stop',
}

describe('validateReportDraft', () => {
  it('accepts a complete, valid draft', () => {
    expect(validateReportDraft(validDraft)).toEqual({})
  })

  it('requires a category', () => {
    const errors = validateReportDraft({ ...validDraft, category: '' })
    expect(errors.category).toMatch(/problem category/)
  })

  it('rejects an unknown category', () => {
    const errors = validateReportDraft({ ...validDraft, category: 'not_a_category' })
    expect(errors.category).toBeDefined()
  })

  it('accepts all six stable category identifiers', () => {
    for (const category of ['overflowing_bin', 'illegal_dumping', 'uncollected_waste', 'open_burning', 'blocked_drain', 'other']) {
      expect(validateReportDraft({ ...validDraft, category }).category).toBeUndefined()
    }
  })

  it('requires a location inside valid ranges', () => {
    expect(validateReportDraft({ ...validDraft, latitude: null, longitude: null }).latitude).toMatch(/Choose the location/)
    expect(validateReportDraft({ ...validDraft, latitude: 91 }).latitude).toBeDefined()
    expect(validateReportDraft({ ...validDraft, longitude: -181 }).latitude).toBeDefined()
  })

  it('bounds the description at 500 characters', () => {
    expect(validateReportDraft({ ...validDraft, description: 'x'.repeat(500) }).description).toBeUndefined()
    expect(validateReportDraft({ ...validDraft, description: 'x'.repeat(501) }).description).toMatch(/500/)
  })

  it('allows an empty description and landmark (both optional)', () => {
    const errors = validateReportDraft({ ...validDraft, description: '', landmark: '' })
    expect(Object.keys(errors)).toHaveLength(0)
  })

  it('bounds the landmark at 120 characters', () => {
    expect(validateReportDraft({ ...validDraft, landmark: 'x'.repeat(121) }).landmark).toMatch(/120/)
  })
})

describe('validatePhotoFile', () => {
  const makeFile = (type: string, size: number) =>
    new File([new Uint8Array(size)], 'photo.' + type.split('/')[1], { type })

  it('accepts jpeg, png and webp', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(validatePhotoFile(makeFile(type, 1000)).ok).toBe(true)
    }
  })

  it('rejects other types with the authored message', () => {
    const result = validatePhotoFile(makeFile('image/gif', 1000))
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/JPG, PNG or WebP/)
  })

  it('rejects files over 5 MB with the recovery message', () => {
    const result = validatePhotoFile(makeFile('image/jpeg', 5 * 1024 * 1024 + 1))
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/larger than 5 MB/)
  })

  it('rejects empty files', () => {
    const result = validatePhotoFile(makeFile('image/jpeg', 0))
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/empty/)
  })
})

describe('auth helpers', () => {
  it('validates display names', () => {
    expect(validateDisplayName('Asha')).toBeNull()
    expect(validateDisplayName('')).toMatch(/Enter a display name/)
    expect(validateDisplayName('x'.repeat(61))).toMatch(/60/)
    expect(validateDisplayName('   ')).toMatch(/Enter a display name/)
  })

  it('validates emails', () => {
    expect(validateEmail('asha@example.com')).toBeNull()
    expect(validateEmail('not-an-email')).toMatch(/valid email/)
    expect(validateEmail('')).toMatch(/Enter your email/)
  })

  it('validates passwords', () => {
    expect(validatePassword('long-enough1')).toBeNull()
    expect(validatePassword('short')).toMatch(/at least 8/)
  })

  it('maps auth errors to plain, recoverable messages', () => {
    expect(authErrorMessage('Invalid login credentials')).toMatch(/incorrect/)
    expect(authErrorMessage('User already registered')).toMatch(/already exists/)
    expect(authErrorMessage('Email not confirmed')).toMatch(/confirm your email/)
    expect(authErrorMessage('Failed to fetch')).toMatch(/could not reach the server/)
  })
})
