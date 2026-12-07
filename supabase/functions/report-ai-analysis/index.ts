// NagarWatch Edge Function: report-ai-analysis
//
// The ONLY component that talks to the Gemini API. The browser never calls
// Gemini directly and never sees the API key. Flow:
//   1. authenticate the caller (Supabase Auth JWT)
//   2. check account state (suspended?) and report ownership (owner or admin)
//   3. require explicit consent, stamp reports.ai_consent_at via RPC
//   4. claim the analysis job atomically (dedupe + quotas + lease) via RPC
//   5. download the compressed JPEG from the PRIVATE storage bucket
//   6. send ONLY the image bytes + a static instruction to Gemini
//      (never the user's e-mail, name, coordinates or report id)
//   7. validate the structured response, store it as an unverified suggestion
//
// Every failure is a stable { error: { code, message } } JSON with a proper
// HTTP status. Manual reporting and admin review continue without AI.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import {
  geminiEndpoint,
  geminiPrompt,
  geminiResponseSchema,
  parseGeminiJson,
  sanitizeAiSuggestion,
} from './_shared/gemini.ts'
import { httpStatusForCode, parseAiLimits } from './_shared/limits.ts'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Max-Age': '86400',
}

function json(status: number, body: unknown, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS, ...extraHeaders },
  })
}

function fail(code: string, message: string, retryAfterSeconds?: number): Response {
  const headers: Record<string, string> = {}
  if (retryAfterSeconds && retryAfterSeconds > 0) {
    headers['Retry-After'] = String(Math.ceil(retryAfterSeconds))
  }
  return json(httpStatusForCode(code), { error: { code, message } }, headers)
}

interface RpcError {
  code: string
  message: string
  retry_after?: number | null
}

/** Parse the structured app_error JSON raised by the database RPCs. */
function parseRpcError(err: { message?: string } | null): RpcError {
  const raw = err?.message ?? ''
  try {
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && typeof parsed.code === 'string') {
      return parsed as RpcError
    }
  } catch {
    // not a structured error
  }
  return { code: 'INTERNAL', message: 'The request could not be completed. Please try again.' }
}

function serviceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL')!
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  return createClient(url, key, { auth: { persistSession: false } })
}

function bearerClient(authorization: string | null): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL')!
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  return createClient(url, anon, {
    auth: { persistSession: false },
    global: { headers: authorization ? { Authorization: authorization } : {} },
  })
}

/** Call Gemini with limited retries for transient failures. */
async function callGemini(
  model: string,
  apiKey: string,
  imageBytes: Uint8Array,
): Promise<{ ok: true; suggestion: NonNullable<ReturnType<typeof sanitizeAiSuggestion>> } | { ok: false; code: string; message: string }> {
  const payload = {
    contents: [
      {
        parts: [
          { inline_data: { mime_type: 'image/jpeg', data: toBase64(imageBytes) } },
          { text: geminiPrompt() },
        ],
      },
    ],
    generationConfig: {
      response_mime_type: 'application/json',
      response_schema: geminiResponseSchema(),
      temperature: 0,
    },
  }

  const backoffs = [0, 800, 2000]
  let lastCode = 'AI_PROVIDER_ERROR'
  let lastMessage = 'The AI service could not be reached. Manual review continues as usual.'

  for (let attempt = 0; attempt < backoffs.length; attempt++) {
    if (backoffs[attempt] > 0) {
      await sleep(backoffs[attempt] + Math.floor(Math.random() * 250))
    }
    try {
      const res = await fetch(geminiEndpoint(model), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30_000),
      })

      if (res.ok) {
        const data = await res.json()
        const text: string | undefined = data?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text ?? '')
          .join('')
        if (!text) {
          return { ok: false, code: 'AI_INVALID_RESPONSE', message: 'The AI returned no usable answer. Manual review continues as usual.' }
        }
        const suggestion = sanitizeAiSuggestion(parseGeminiJson(text))
        if (!suggestion) {
          return { ok: false, code: 'AI_INVALID_RESPONSE', message: 'The AI answer did not match the expected format. Manual review continues as usual.' }
        }
        return { ok: true, suggestion }
      }

      // Quota exhaustion and auth problems must NOT be retried.
      if (res.status === 429) {
        return { ok: false, code: 'AI_QUOTA_EXCEEDED', message: 'The AI service quota is exhausted for now. Manual review continues as usual.' }
      }
      if (res.status === 400) {
        // A 400 can mean a rejected API key/model OR an unusable image. Only
        // blame the configuration when the provider actually says so,
        // otherwise report it as a transient provider problem.
        const detail = await res.text().catch(() => '')
        if (/api[_ ]?key|api key not valid|permission|unauthenticated|unauthorized/i.test(detail)) {
          return { ok: false, code: 'AI_NOT_CONFIGURED', message: 'The AI service rejected the request. Check the configured API key and model.' }
        }
        lastMessage = 'The AI service could not read the photograph. Manual review continues as usual.'
        continue
      }
      if (res.status === 401 || res.status === 403) {
        return { ok: false, code: 'AI_NOT_CONFIGURED', message: 'The AI service rejected the request. Check the configured API key and model.' }
      }
      if (res.status === 404) {
        return { ok: false, code: 'AI_MODEL_UNAVAILABLE', message: 'The configured AI model is not available. Update the GEMINI_MODEL setting.' }
      }
      // 5xx and other statuses: transient, retry.
      lastMessage = 'The AI service had a temporary problem. Manual review continues as usual.'
    } catch {
      lastMessage = 'The AI service could not be reached. Manual review continues as usual.'
    }
  }

  return { ok: false, code: lastCode, message: lastMessage }
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }
  if (req.method !== 'POST') {
    return fail('INVALID_REQUEST', 'Use POST with a JSON body.')
  }

  const limits = parseAiLimits(Deno.env)
  const apiKey = Deno.env.get('GEMINI_API_KEY')
  if (!apiKey) {
    return fail('AI_NOT_CONFIGURED', 'AI analysis is not configured. Manual reporting and review continue as usual.')
  }

  let body: { report_id?: string; consent?: boolean }
  try {
    body = await req.json()
  } catch {
    return fail('INVALID_REQUEST', 'The request body must be JSON.')
  }

  const reportId = body.report_id
  if (typeof reportId !== 'string' || !/^[0-9a-f-]{36}$/i.test(reportId)) {
    return fail('INVALID_REQUEST', 'A valid report reference is required.')
  }

  // 1. Authenticate the caller.
  const userClient = bearerClient(req.headers.get('Authorization'))
  const { data: authData, error: authError } = await userClient.auth.getUser()
  const user = authData?.user
  if (authError || !user) {
    return fail('AUTH_REQUIRED', 'Please sign in and try again.')
  }

  const service = serviceClient()

  // 2. Account state.
  const { data: profile } = await service
    .from('profiles')
    .select('role, suspended_at')
    .eq('id', user.id)
    .single()
  if (!profile) {
    return fail('AUTH_REQUIRED', 'Please sign in and try again.')
  }
  if (profile.suspended_at) {
    return fail('ACCOUNT_SUSPENDED', 'This account cannot request AI analysis.')
  }
  const isAdmin = profile.role === 'admin' || profile.role === 'super_admin'

  // 3. Explicit consent (mandatory, never pre-checked in the UI).
  if (body.consent !== true) {
    return fail(
      'CONSENT_REQUIRED',
      'Explicit consent is required. Google may use submitted content to improve its products on the Gemini free tier.',
    )
  }

  // 4. Atomic job claim: dedupe, quotas, lease, consent stamping.
  const { data: claimData, error: claimError } = await service.rpc('claim_ai_job', {
    p_report_id: reportId,
    p_requester_id: user.id,
    p_is_admin: isAdmin,
    p_consent: true,
    p_user_hourly: limits.userHourly,
    p_user_daily: limits.userDaily,
    p_global_daily: limits.globalDaily,
    p_lease_seconds: limits.leaseSeconds,
    p_max_attempts: limits.maxAttempts,
  })

  if (claimError) {
    const rpcErr = parseRpcError(claimError)
    return fail(rpcErr.code, rpcErr.message, rpcErr.retry_after ?? undefined)
  }

  const claim = claimData as {
    state: 'claimed' | 'processing' | 'completed' | 'failed'
    job: Record<string, unknown>
  }

  if (claim.state !== 'claimed') {
    // Existing job: return its current state (and cached result if any).
    return json(200, { job: claim.job, suggestion: claim.job.result ?? null })
  }

  const jobId = claim.job.id as string

  // 5. Download the (already compressed) image from private storage.
  const photoPath = claim.job.report_id
    ? (await service.from('reports').select('photo_path').eq('id', reportId).single()).data?.photo_path
    : null
  if (!photoPath) {
    await service.rpc('finish_ai_job', { p_job_id: jobId, p_success: false, p_error_code: 'NO_PHOTO' })
    return fail('NO_PHOTO', 'This report has no photograph to analyze.')
  }

  const { data: blob, error: downloadError } = await service.storage
    .from('report-images')
    .download(photoPath)
  if (downloadError || !blob) {
    await service.rpc('finish_ai_job', { p_job_id: jobId, p_success: false, p_error_code: 'IMAGE_DOWNLOAD_FAILED' })
    return fail('NO_PHOTO', 'The photograph could not be read from storage.')
  }
  const imageBytes = new Uint8Array(await blob.arrayBuffer())
  if (imageBytes.byteLength === 0 || imageBytes.byteLength > 5 * 1024 * 1024) {
    await service.rpc('finish_ai_job', { p_job_id: jobId, p_success: false, p_error_code: 'IMAGE_SIZE_INVALID' })
    return fail('NO_PHOTO', 'The photograph has an unexpected size and cannot be analyzed.')
  }

  // 6-7. Call Gemini, validate, store the suggestion.
  const result = await callGemini(limits.model, apiKey, imageBytes)
  if (!result.ok) {
    await service.rpc('finish_ai_job', { p_job_id: jobId, p_success: false, p_error_code: result.code })
    return fail(result.code, result.message)
  }

  const { data: finishData, error: finishError } = await service.rpc('finish_ai_job', {
    p_job_id: jobId,
    p_success: true,
    p_result: {
      is_waste_related: result.suggestion.isWasteRelated,
      category: result.suggestion.category,
      severity: result.suggestion.severity,
      description: result.suggestion.description,
    },
  })
  if (finishError) {
    return fail('INTERNAL', 'The analysis finished but the result could not be stored. Please try again.')
  }

  return json(200, {
    job: (finishData as { job: unknown })?.job ?? null,
    suggestion: {
      is_waste_related: result.suggestion.isWasteRelated,
      category: result.suggestion.category,
      severity: result.suggestion.severity,
      description: result.suggestion.description,
    },
  })
})
