/**
 * Shared configuration parsing for the report-ai-analysis Edge Function.
 * Pure TypeScript so quota defaults can be unit-tested with Vitest.
 *
 * Every value is an Edge Function secret/env var and has a conservative
 * default. Actual provider quotas depend on the configured model and the
 * account's free tier - operators must verify current limits (see
 * SETUP_GUIDE.md) and keep the global budget BELOW the provider quota.
 */

export interface AiLimits {
  /** Max new AI jobs per user per hour (default 5). */
  userHourly: number
  /** Max new AI jobs per user per day (default 20). */
  userDaily: number
  /** Global daily budget across all users (default 200). */
  globalDaily: number
  /** Processing lease seconds before a crashed job can be reclaimed. */
  leaseSeconds: number
  /** Max attempts (claims that may reach the provider) per report. */
  maxAttempts: number
  /** Gemini model id (configurable; default a broadly available free model). */
  model: string
  // Default is gemini-3.5-flash-lite: on the Gemini free tier the Flash-Lite
  // family carries by far the largest daily allowance (measured 2026-12-07:
  // ~500 requests/day and ~15 RPM, versus ~20 requests/day for the Flash
  // models), which is the binding constraint for a voluntary add-on. Google
  // no longer publishes per-model free-tier tables and points to AI Studio
  // (https://ai.google.dev/gemini-api/docs/rate-limits); confirm in the console.
}

function parsePositiveInt(value: string | undefined, fallback: number, max: number): number {
  const n = Number.parseInt(value ?? '', 10)
  if (!Number.isFinite(n) || n < 1) return fallback
  return Math.min(n, max)
}

export function parseAiLimits(env: Record<string, string | undefined>): AiLimits {
  return {
    userHourly: parsePositiveInt(env.AI_USER_HOURLY, 5, 100),
    userDaily: parsePositiveInt(env.AI_USER_DAILY, 20, 1000),
    globalDaily: parsePositiveInt(env.AI_GLOBAL_DAILY, 200, 10000),
    leaseSeconds: parsePositiveInt(env.AI_LEASE_SECONDS, 180, 600),
    maxAttempts: parsePositiveInt(env.AI_MAX_ATTEMPTS, 3, 10),
    model: (env.GEMINI_MODEL && env.GEMINI_MODEL.trim()) || 'gemini-3.5-flash-lite',
  }
}

/** HTTP status mapping for stable error codes returned to the browser. */
export function httpStatusForCode(code: string): number {
  switch (code) {
    case 'AUTH_REQUIRED':
      return 401
    case 'CONSENT_REQUIRED':
    case 'FORBIDDEN':
    case 'ACCOUNT_SUSPENDED':
      return 403
    case 'NOT_FOUND':
    case 'NO_PHOTO':
      return 404
    case 'INVALID_REQUEST':
    case 'INVALID_INPUT':
      return 400
    case 'RATE_LIMITED':
    case 'AI_QUOTA_EXCEEDED':
      return 429
    case 'AI_NOT_CONFIGURED':
      return 503
    case 'AI_PROVIDER_ERROR':
    case 'AI_INVALID_RESPONSE':
      return 502
    default:
      return 500
  }
}
