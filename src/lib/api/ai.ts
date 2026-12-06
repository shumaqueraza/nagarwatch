import { supabase } from '../supabase'
import { env } from '../env'
import { AppError, toAppError } from '../errors'
import type { AiJob, AiSuggestionRecord } from '../types'

/**
 * AI analysis requests. The browser only talks to the report-ai-analysis
 * Edge Function (with the user's JWT); Gemini is called exclusively
 * server-side and the API key never reaches the browser.
 */

export interface AiAnalysisResponse {
  job: AiJob | null
  suggestion: AiSuggestionRecord | null
}

export async function requestAiAnalysis(reportId: string, consent: boolean): Promise<AiAnalysisResponse> {
  let response: Response
  try {
    const { data: sessionData } = await supabase.auth.getSession()
    const token = sessionData.session?.access_token
    response = await fetch(`${env.supabaseUrl}/functions/v1/report-ai-analysis`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ report_id: reportId, consent }),
    })
  } catch {
    throw new AppError('NETWORK', 'We could not reach the server. Check your connection and try again.')
  }

  let payload: { job?: AiJob | null; suggestion?: AiSuggestionRecord | null; error?: { code: string; message: string } }
  try {
    payload = await response.json()
  } catch {
    throw new AppError('INTERNAL', 'The AI service returned an unexpected response. Please try again.')
  }

  if (!response.ok) {
    const err = payload.error
    throw new AppError(
      err?.code ?? 'INTERNAL',
      err?.message ?? 'The AI analysis could not be completed. Manual review continues as usual.',
      response.status === 429 ? Number(response.headers.get('Retry-After') ?? 0) || null : null,
    )
  }

  return { job: payload.job ?? null, suggestion: payload.suggestion ?? null }
}

export { toAppError }
