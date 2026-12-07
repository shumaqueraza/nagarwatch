// NagarWatch Edge Function: cleanup-report-images
//
// Storage/DB reconciliation. Storage uploads and database transactions are
// not atomic, so an image can end up stored but never referenced ("orphan")
// when a client crashes between upload and attach_report_image. This
// admin-only function:
//   * mode {report_id}: reconcile one report folder - delete objects under
//     {owner}/{report}/ that no report_images/reports row references.
//   * mode {sweep: true}: walk up to N user folders per invocation and
//     reconcile each report folder found there. Repeatable; the response
//     reports how many folders remain so the admin can run it again.
//
// Never deletes objects that ARE referenced, and never touches other buckets.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { httpStatusForCode } from '../report-ai-analysis/_shared/limits.ts'

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Max-Age': '86400',
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  })
}

function fail(code: string, message: string): Response {
  return json(httpStatusForCode(code), { error: { code, message } })
}

const BUCKET = 'report-images'
const MAX_FOLDERS_PER_RUN = 200

function serviceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL')!
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  return createClient(url, key, { auth: { persistSession: false } })
}

interface StorageObjectMeta {
  name: string
  id: string | null
}

async function reconcileReportFolder(
  service: SupabaseClient,
  ownerSegment: string,
  reportId: string,
): Promise<{ deleted: string[]; warnings: string[] }> {
  const deleted: string[] = []
  const warnings: string[] = []

  const { data: report } = await service
    .from('reports')
    .select('id, reporter_id, photo_path, resolution_photo_path')
    .eq('id', reportId)
    .maybeSingle()

  const referenced = new Set<string>()
  if (report) {
    if (report.reporter_id !== ownerSegment) {
      // Folder layout mismatch - do not touch anything automatically.
      warnings.push(`${ownerSegment}/${reportId}: owner mismatch with folder layout`)
      return { deleted, warnings }
    }
    if (report.photo_path) referenced.add(report.photo_path)
    if (report.resolution_photo_path) referenced.add(report.resolution_photo_path)
    const { data: images } = await service
      .from('report_images')
      .select('storage_path')
      .eq('report_id', reportId)
    for (const row of images ?? []) referenced.add(row.storage_path)
  } else {
    warnings.push(`${ownerSegment}/${reportId}: no report row; folder is fully orphaned`)
  }

  const { data: objects, error: listError } = await service.storage
    .from(BUCKET)
    .list(ownerSegment + '/' + reportId, { limit: 100, sortBy: { column: 'name', order: 'asc' } })
  if (listError) {
    warnings.push(`${ownerSegment}/${reportId}: list failed (${listError.message})`)
    return { deleted, warnings }
  }

  for (const obj of (objects ?? []) as StorageObjectMeta[]) {
    if (!obj.id) continue // nested "folder" entry, not an object
    const fullPath = `${ownerSegment}/${reportId}/${obj.name}`
    if (!/\.(jpg)$/.test(obj.name)) {
      warnings.push(`${fullPath}: unexpected file type left untouched`)
      continue
    }
    if (!referenced.has(fullPath)) {
      const { error: removeError } = await service.storage.from(BUCKET).remove([fullPath])
      if (removeError) {
        warnings.push(`${fullPath}: delete failed (${removeError.message})`)
      } else {
        deleted.push(fullPath)
      }
    }
  }

  // Referenced-but-missing objects (DB row without storage object).
  for (const ref of referenced) {
    const exists = (objects ?? []).some((o) => `${ownerSegment}/${reportId}/${o.name}` === ref)
    if (!exists) warnings.push(`${ref}: referenced in the database but missing in storage`)
  }

  return { deleted, warnings }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS })
  }
  if (req.method !== 'POST') {
    return fail('INVALID_REQUEST', 'Use POST with a JSON body.')
  }

  const service = serviceClient()

  // Admin-only.
  const { data: authData } = await service.auth.getUser(
    req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '') ?? '',
  )
  const user = authData?.user
  if (!user) {
    return fail('AUTH_REQUIRED', 'Please sign in and try again.')
  }
  const { data: profile } = await service
    .from('profiles')
    .select('role, suspended_at')
    .eq('id', user.id)
    .single()
  if (
    !profile ||
    profile.suspended_at ||
    (profile.role !== 'admin' && profile.role !== 'super_admin')
  ) {
    return fail('FORBIDDEN', 'Administrator access is required.')
  }

  let body: { report_id?: string; sweep?: boolean }
  try {
    body = await req.json()
  } catch {
    body = {}
  }

  if (body.report_id) {
    // Scoped mode: reconcile one report folder.
    const { data: report } = await service
      .from('reports')
      .select('reporter_id')
      .eq('id', body.report_id)
      .maybeSingle()
    if (!report) return fail('NOT_FOUND', 'We could not find that report.')

    const result = await reconcileReportFolder(service, report.reporter_id, body.report_id)
    return json(200, { mode: 'report', ...result })
  }

  // Sweep mode: walk user folders (capped per invocation).
  const { data: userFolders, error: rootError } = await service.storage
    .from(BUCKET)
    .list('', { limit: 1000, sortBy: { column: 'name', order: 'asc' } })
  if (rootError) {
    return fail('INTERNAL', `Could not list storage folders: ${rootError.message}`)
  }

  const deleted: string[] = []
  const warnings: string[] = []
  let scanned = 0
  let remaining = 0

  const folders = (userFolders ?? []).filter((f) => !f.id)
  for (let i = 0; i < folders.length; i++) {
    if (i >= MAX_FOLDERS_PER_RUN) {
      remaining++
      continue
    }
    const ownerSegment = folders[i].name
    const { data: reportFolders } = await service.storage
      .from(BUCKET)
      .list(ownerSegment, { limit: 200 })
    for (const rf of (reportFolders ?? []).filter((f) => !f.id)) {
      scanned++
      const result = await reconcileReportFolder(service, ownerSegment, rf.name)
      deleted.push(...result.deleted)
      warnings.push(...result.warnings)
    }
  }

  return json(200, {
    mode: 'sweep',
    scanned_report_folders: scanned,
    user_folders_remaining: remaining,
    deleted,
    warnings,
  })
})
