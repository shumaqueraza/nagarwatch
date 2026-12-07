import { describe, expect, it } from 'vitest'
import {
  geminiEndpoint,
  geminiPrompt,
  geminiResponseSchema,
  parseGeminiJson,
  sanitizeAiSuggestion,
  sanitizeDescription,
} from './gemini'
import { httpStatusForCode, parseAiLimits } from './limits'

describe('sanitizeAiSuggestion (validates Gemini output before persisting)', () => {
  it('accepts a well-formed suggestion', () => {
    const parsed = sanitizeAiSuggestion({
      is_waste_related: true,
      category: 'overflowing_bin',
      severity: 'medium',
      description: 'An overflowing public waste bin.',
    })
    expect(parsed).not.toBeNull()
    expect(parsed?.category).toBe('overflowing_bin')
    expect(parsed?.severity).toBe('medium')
    expect(parsed?.isWasteRelated).toBe(true)
  })

  it('rejects payloads with an unknown category or severity', () => {
    expect(sanitizeAiSuggestion({ is_waste_related: true, category: 'nonsense', severity: 'low', description: 'x' })).toBeNull()
    expect(sanitizeAiSuggestion({ is_waste_related: true, category: 'other', severity: 'extreme', description: 'x' })).toBeNull()
  })

  it('rejects missing or mistyped required fields', () => {
    expect(sanitizeAiSuggestion({ category: 'other', severity: 'low', description: 'x' })).toBeNull()
    expect(sanitizeAiSuggestion({ is_waste_related: 'yes', category: 'other', severity: 'low', description: 'x' })).toBeNull()
    expect(sanitizeAiSuggestion({ is_waste_related: true, category: 'other', severity: 'low' })).toBeNull()
    expect(sanitizeAiSuggestion(null)).toBeNull()
    expect(sanitizeAiSuggestion('text')).toBeNull()
    expect(sanitizeAiSuggestion([1, 2])).toBeNull()
  })

  it('sanitizes the description: control characters removed, length bounded', () => {
    const parsed = sanitizeAiSuggestion({
      is_waste_related: true,
      category: 'other',
      severity: 'low',
      description: 'Text\u0007with\u001fcontrol\u0008chars ' + 'word '.repeat(200),
    })
    expect(parsed?.description).not.toMatch(/[\u0000-\u001f]/)
    expect(parsed?.description.length).toBeLessThanOrEqual(400)
  })
})

describe('parseGeminiJson', () => {
  it('parses plain JSON', () => {
    expect(parseGeminiJson('{"a":1}')).toEqual({ a: 1 })
  })
  it('tolerates stray code fences', () => {
    expect(parseGeminiJson('```json\n{"a":1}\n```')).toEqual({ a: 1 })
  })
  it('throws on invalid input (caller records a failure code)', () => {
    expect(() => parseGeminiJson('not json')).toThrow()
  })
})

describe('sanitizeDescription', () => {
  it('strips control characters and collapses whitespace', () => {
    expect(sanitizeDescription('a\u0000b\u0007c   d')).toBe('a b c d')
  })
  it('bounds length', () => {
    expect(sanitizeDescription('x'.repeat(1000), 100)).toHaveLength(100)
  })
})

describe('gemini request helpers', () => {
  it('builds the REST endpoint for a model', () => {
    expect(geminiEndpoint('gemini-2.5-flash')).toContain('/v1beta/models/gemini-2.5-flash:generateContent')
  })
  it('includes a required structured schema with the six categories', () => {
    const schema = geminiResponseSchema()
    const categoryEnum = schema.properties.category.enum
    expect(categoryEnum).toEqual([
      'overflowing_bin',
      'illegal_dumping',
      'uncollected_waste',
      'open_burning',
      'blocked_drain',
      'other',
    ])
    expect(schema.required).toContain('is_waste_related')
  })
  it('the static prompt sends no personal data fields', () => {
    const prompt = geminiPrompt()
    expect(prompt.toLowerCase()).not.toContain('email')
    expect(prompt.toLowerCase()).not.toContain('@')
    expect(prompt).not.toMatch(/\blatitude\b/i)
    expect(prompt).not.toMatch(/\blongitude\b/i)
    expect(prompt).not.toMatch(/\breport id\b/i)
    expect(prompt).toMatch(/is_waste_related/)
  })
})

describe('parseAiLimits (configurable, conservative defaults)', () => {
  it('uses documented defaults when env is empty', () => {
    const limits = parseAiLimits({})
    expect(limits.userHourly).toBe(5)
    expect(limits.userDaily).toBe(20)
    expect(limits.globalDaily).toBe(200)
    expect(limits.leaseSeconds).toBe(180)
    expect(limits.maxAttempts).toBe(3)
    expect(limits.model).toBe('gemini-3.5-flash-lite')
  })

  it('parses and clamps configured values', () => {
    const limits = parseAiLimits({
      AI_USER_HOURLY: '10',
      AI_USER_DAILY: '40',
      AI_GLOBAL_DAILY: '500',
      AI_LEASE_SECONDS: '300',
      AI_MAX_ATTEMPTS: '2',
      GEMINI_MODEL: 'gemini-3.6-flash',
    })
    expect(limits.userHourly).toBe(10)
    expect(limits.globalDaily).toBe(500)
    expect(limits.leaseSeconds).toBe(300)
    expect(limits.maxAttempts).toBe(2)
    expect(limits.model).toBe('gemini-3.6-flash')
  })

  it('falls back to defaults for invalid values', () => {
    const limits = parseAiLimits({ AI_USER_HOURLY: 'zero', AI_GLOBAL_DAILY: '-5' })
    expect(limits.userHourly).toBe(5)
    expect(limits.globalDaily).toBe(200)
  })
})

describe('httpStatusForCode', () => {
  it('maps quota exhaustion to 429', () => {
    expect(httpStatusForCode('AI_QUOTA_EXCEEDED')).toBe(429)
    expect(httpStatusForCode('RATE_LIMITED')).toBe(429)
  })
  it('maps auth/consent/ownership failures to 4xx', () => {
    expect(httpStatusForCode('AUTH_REQUIRED')).toBe(401)
    expect(httpStatusForCode('CONSENT_REQUIRED')).toBe(403)
    expect(httpStatusForCode('FORBIDDEN')).toBe(403)
    expect(httpStatusForCode('NOT_FOUND')).toBe(404)
    expect(httpStatusForCode('INVALID_REQUEST')).toBe(400)
  })
  it('maps provider problems to 5xx', () => {
    expect(httpStatusForCode('AI_NOT_CONFIGURED')).toBe(503)
    expect(httpStatusForCode('AI_PROVIDER_ERROR')).toBe(502)
    expect(httpStatusForCode('AI_INVALID_RESPONSE')).toBe(502)
    expect(httpStatusForCode('SOMETHING_ELSE')).toBe(500)
  })
})
