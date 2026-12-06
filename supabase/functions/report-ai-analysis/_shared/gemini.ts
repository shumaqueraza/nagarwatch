/**
 * Shared AI response validation for the report-ai-analysis Edge Function.
 * Pure TypeScript (no Deno APIs) so the same rules can be unit-tested with
 * Vitest. Gemini output is advisory only and is validated before anything is
 * persisted; administrator-confirmed values are never touched by these results.
 */

export const AI_CATEGORY_IDS = [
  'overflowing_bin',
  'illegal_dumping',
  'uncollected_waste',
  'open_burning',
  'blocked_drain',
  'other',
] as const

export const AI_SEVERITY_IDS = ['low', 'medium', 'high'] as const

export type AiCategoryId = (typeof AI_CATEGORY_IDS)[number]
export type AiSeverityId = (typeof AI_SEVERITY_IDS)[number]

export interface AiSuggestion {
  isWasteRelated: boolean
  category: AiCategoryId
  severity: AiSeverityId
  description: string
}

/** Strip control characters and bound the length of AI free text. */
export function sanitizeDescription(raw: string, maxLength = 400): string {
  return raw
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

/**
 * Extract the model's JSON payload. Gemini with response_mime_type
 * application/json returns a plain JSON string, but tolerate stray code
 * fences just in case.
 */
export function parseGeminiJson(text: string): unknown {
  const trimmed = text.trim()
  const withoutFences = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  return JSON.parse(withoutFences)
}

/**
 * Validate and normalize a parsed Gemini payload. Returns null when the
 * payload does not match the agreed schema; callers then record a stable
 * failure code instead of storing unvalidated data.
 */
export function sanitizeAiSuggestion(raw: unknown): AiSuggestion | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as Record<string, unknown>

  if (typeof obj.is_waste_related !== 'boolean') return null
  if (
    typeof obj.category !== 'string' ||
    !AI_CATEGORY_IDS.includes(obj.category as AiCategoryId)
  ) {
    return null
  }
  if (
    typeof obj.severity !== 'string' ||
    !AI_SEVERITY_IDS.includes(obj.severity as AiSeverityId)
  ) {
    return null
  }
  if (typeof obj.description !== 'string') return null

  return {
    isWasteRelated: obj.is_waste_related,
    category: obj.category as AiCategoryId,
    severity: obj.severity as AiSeverityId,
    description: sanitizeDescription(obj.description),
  }
}

/** The Gemini REST endpoint for a given model id. */
export function geminiEndpoint(model: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`
}

/** Structured-output schema sent with the request. */
export function geminiResponseSchema() {
  return {
    type: 'object',
    properties: {
      is_waste_related: { type: 'boolean' },
      category: { type: 'string', enum: AI_CATEGORY_IDS },
      severity: { type: 'string', enum: AI_SEVERITY_IDS },
      description: { type: 'string' },
    },
    required: ['is_waste_related', 'category', 'severity', 'description'],
  }
}

/**
 * The instruction sent to Gemini. Authored, static, and deliberately free of
 * any user personal data: no e-mail, no name, no coordinates, no report id.
 */
export function geminiPrompt(): string {
  return [
    'You are assisting a municipal waste-reporting service.',
    'The image is a citizen-submitted photograph of a possible waste problem.',
    'Answer with a JSON object that has exactly these keys:',
    '- "is_waste_related": boolean, true only if the photo clearly shows waste, garbage, dumping, burning waste, an overflowing bin, or waste blocking a drain.',
    '- "category": one of "overflowing_bin", "illegal_dumping", "uncollected_waste", "open_burning", "blocked_drain", "other".',
    '- "severity": one of "low", "medium", "high" - a rough visual estimate only.',
    '- "description": one short factual sentence (max 30 words) describing what is visible. Do not guess locations, names, or health risks.',
    'If the photo does not clearly show a waste problem, set is_waste_related to false, use category "other" and severity "low", and describe what IS visible.',
  ].join('\n')
}
