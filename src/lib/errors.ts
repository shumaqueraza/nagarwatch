/**
 * Error mapping: the database RPCs raise structured JSON messages
 * { code, message, retry_after, current_version }. This module converts any
 * Supabase/network failure into a stable AppError with an authored,
 * recoverable user message.
 */

export class AppError extends Error {
  readonly code: string
  readonly retryAfterSeconds: number | null
  readonly currentVersion: number | null

  constructor(code: string, message: string, retryAfterSeconds: number | null = null, currentVersion: number | null = null) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.retryAfterSeconds = retryAfterSeconds
    this.currentVersion = currentVersion
  }

  get isVersionConflict(): boolean {
    return this.code === 'VERSION_CONFLICT'
  }
}

function friendlyMessage(code: string, serverMessage: string | undefined): string {
  if (serverMessage) return serverMessage
  switch (code) {
    case 'AUTH_REQUIRED':
      return 'Please sign in and try again.'
    case 'FORBIDDEN':
      return 'You do not have access to this action.'
    case 'NOT_FOUND':
      return 'We could not find that report.'
    case 'RATE_LIMITED':
      return 'You have reached the limit for now. Please try again in a few minutes.'
    case 'ACCOUNT_SUSPENDED':
      return 'This account cannot perform that action. Contact the municipal team if you think this is a mistake.'
    case 'VERSION_CONFLICT':
      return 'This report was updated by someone else while you were editing.'
    case 'AI_QUOTA_EXCEEDED':
      return 'The AI analysis limit has been reached for now. Manual reporting and review continue as usual.'
    case 'CONSENT_REQUIRED':
      return 'Explicit consent is required before a photo can be sent for AI analysis.'
    default:
      return 'Something went wrong. Please try again.'
  }
}

export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err

  const anyErr = err as { message?: string; code?: string; details?: string; hint?: string } | null

  // Network / connection failures from supabase-js or fetch.
  const message = anyErr?.message ?? ''
  if (/failed to fetch|networkerror|load failed|network request/i.test(message)) {
    return new AppError('NETWORK', 'We could not reach the server. Check your connection and try again.')
  }

  // Structured app_error JSON raised by the database.
  if (message.startsWith('{')) {
    try {
      const parsed = JSON.parse(message) as { code?: string; message?: string; retry_after?: number | null; current_version?: number | null }
      if (parsed.code) {
        return new AppError(
          parsed.code,
          friendlyMessage(parsed.code, parsed.message),
          parsed.retry_after ?? null,
          parsed.current_version ?? null,
        )
      }
    } catch {
      // fall through
    }
  }

  // PostgreSQL native errors surfaced through PostgREST.
  if (anyErr?.code === '23505') {
    return new AppError('DUPLICATE', 'That entry already exists.')
  }
  if (anyErr?.code === '42501' || /permission denied/i.test(message) || /row-level security/i.test(message)) {
    return new AppError('FORBIDDEN', 'You do not have access to this action.')
  }

  return new AppError('INTERNAL', friendlyMessage('INTERNAL', undefined))
}

/** retry_after as human text for inline messages. */
export function retryAfterText(seconds: number | null): string | null {
  if (!seconds || seconds <= 0) return null
  if (seconds < 90) return `Try again in about ${Math.ceil(seconds / 15) * 15} seconds.`
  return `Try again in about ${Math.ceil(seconds / 60)} minutes.`
}
