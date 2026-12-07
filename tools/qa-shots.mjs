#!/usr/bin/env node
/**
 * Visual QA harness. Serves the production build with `vite preview`,
 * intercepts every Supabase network call with realistic fixtures, and
 * captures screenshots of all routes across the viewport matrix.
 *
 * Usage: node tools/qa-shots.mjs   (expects `npm run build` first)
 * Output: tools/qa-shots/*.png
 */
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const outDir = path.join(root, 'tools', 'qa-shots')
const PORT = 4173
const BASE = `http://127.0.0.1:${PORT}`

async function waitForServer(retries = 60) {
  for (let i = 0; i < retries; i++) {
    try {
      const res = await fetch(BASE)
      if (res.ok) return
    } catch {}
    await new Promise((r) => setTimeout(r, 300))
  }
  throw new Error('preview server did not start')
}
const SB = 'https://test-project.supabase.co'

fs.rmSync(outDir, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })

/* ---- tiny PNG generator (solid gradient placeholder "photo") ---- */
function makePng(w, h, seed) {
  const rows = []
  for (let y = 0; y < h; y++) {
    const row = Buffer.alloc(1 + w * 3)
    row[0] = 0
    for (let x = 0; x < w; x++) {
      const r = 40 + ((x * 2 + seed * 37) % 90)
      const g = 70 + ((y + seed * 61) % 90)
      const b = 45 + ((x + y + seed * 29) % 60)
      row.writeUInt8(r, 1 + x * 3)
      row.writeUInt8(g, 2 + x * 3)
      row.writeUInt8(b, 3 + x * 3)
    }
    rows.push(row)
  }
  const raw = Buffer.concat(rows)
  const idat = zlib.deflateSync(raw)
  const chunk = (type, data) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const body = Buffer.concat([Buffer.from(type), data])
    const crcTable = []
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      crcTable[n] = c >>> 0
    }
    let crc = 0xffffffff
    for (const byte of body) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8)
    crc = (crc ^ 0xffffffff) >>> 0
    const crcBuf = Buffer.alloc(4)
    crcBuf.writeUInt32BE(crc)
    return Buffer.concat([len, body, crcBuf])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(w, 0)
  ihdr.writeUInt32BE(h, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 2 // color type RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const png1 = makePng(64, 64, 1)
const png2 = makePng(320, 240, 2)

/* ---- fixtures ---- */
const citizenId = '11111111-1111-1111-1111-111111111111'
const adminId = '22222222-2222-2222-2222-222222222222'

const makeSession = (userId, email) => ({
  access_token: 'fake-access-token',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  refresh_token: 'fake-refresh-token',
  user: {
    id: userId,
    email,
    aud: 'authenticated',
    role: 'authenticated',
    email_confirmed_at: new Date().toISOString(),
    app_metadata: { provider: 'email' },
    user_metadata: { display_name: email.startsWith('admin') ? 'Municipal Admin' : 'Asha K' },
    created_at: '2026-11-01T09:00:00Z',
  },
})

const makeProfile = (userId, name, role) => ({
  id: userId,
  display_name: name,
  role,
  suspended_at: null,
  created_at: '2026-11-01T09:00:00Z',
  updated_at: '2026-11-20T09:00:00Z',
})

const cat = ['overflowing_bin', 'illegal_dumping', 'uncollected_waste', 'open_burning', 'blocked_drain', 'other']
const statuses = ['pending', 'assigned', 'in_progress', 'resolved', 'rejected']
const sev = [null, 'low', 'medium', 'high']

const makeReport = (i) => ({
  id: `a1b2c3d${i}-1111-4111-8111-11111111111${i % 10}`,
  reporter_id: citizenId,
  category: cat[i % 6],
  description: i % 2 ? 'Bin has not been emptied since Friday. Bags piled beside it.' : null,
  latitude: 12.9716 + i * 0.004,
  longitude: 77.5946 + i * 0.003,
  landmark: i % 3 ? 'Near the bus stop' : null,
  status: statuses[i % 5],
  severity: sev[i % 4],
  assigned_team: ['pending', 'assigned', 'in_progress'].includes(statuses[i % 5]) && i % 2 ? 'Ward 3 Crew' : null,
  photo_path: i % 2 === 0 ? `${citizenId}/r-${i}/before.jpg` : null,
  resolution_photo_path: statuses[i % 5] === 'resolved' ? `${citizenId}/r-${i}/after.jpg` : null,
  resolution_note: statuses[i % 5] === 'resolved' ? 'Bin emptied and area washed down.' : null,
  rejection_reason: statuses[i % 5] === 'rejected' ? 'Verified as household waste already collected.' : null,
  ai_category: i % 3 === 0 ? cat[(i + 1) % 6] : null,
  ai_severity: i % 3 === 0 ? 'medium' : null,
  ai_description: i % 3 === 0 ? 'Overflowing public waste bin with bags around it.' : null,
  ai_processed_at: i % 3 === 0 ? '2026-12-03T10:00:00Z' : null,
  ai_consent_at: i % 3 === 0 ? '2026-12-03T10:00:00Z' : null,
  version: 2 + i,
  created_at: `2026-12-0${(i % 6) + 1}T08:${String(10 + i).padStart(2, '0')}:00Z`,
  updated_at: `2026-12-0${(i % 6) + 1}T1${i % 6}:30:00Z`,
  last_public_update_at: `2026-12-0${(i % 6) + 1}T1${i % 6}:30:00Z`,
})

const reports = Array.from({ length: 13 }, (_, i) => makeReport(i + 1))

const updatesFor = (reportId) => [
  {
    id: 'u1-' + reportId.slice(0, 8),
    report_id: reportId,
    actor_id: adminId,
    from_status: null,
    to_status: 'pending',
    message: 'Report received. It will be reviewed by the municipal team.',
    visibility: 'public',
    created_at: '2026-12-02T08:10:00Z',
  },
  {
    id: 'u2-' + reportId.slice(0, 8),
    report_id: reportId,
    actor_id: adminId,
    from_status: 'pending',
    to_status: 'assigned',
    message: 'Status updated to Assigned.',
    visibility: 'public',
    created_at: '2026-12-02T12:00:00Z',
  },
  {
    id: 'u3-' + reportId.slice(0, 8),
    report_id: reportId,
    actor_id: adminId,
    from_status: null,
    to_status: null,
    message: 'Crew reported the road was blocked during the first visit.',
    visibility: 'internal',
    created_at: '2026-12-02T12:05:00Z',
  },
]

const detailFor = (report, isCitizen) => ({
  report,
  images: report.photo_path
    ? [
        {
          id: 'img1',
          report_id: report.id,
          kind: 'before',
          storage_path: report.photo_path,
          mime_type: 'image/jpeg',
          byte_size: 123456,
          width: 1600,
          height: 1200,
          owner_id: citizenId,
          created_at: '2026-12-02T08:00:00Z',
        },
      ]
    : [],
  updates: isCitizen ? updatesFor(report.id).filter((u) => u.visibility === 'public') : updatesFor(report.id),
  review_requests:
    report.status === 'resolved'
      ? [
          {
            id: 'q1-' + report.id.slice(0, 8),
            report_id: report.id,
            requester_id: citizenId,
            reason: 'There is still waste near the corner.',
            status: 'open',
            created_at: '2026-12-05T09:00:00Z',
            reviewed_at: null,
            reviewed_by: null,
          },
        ]
      : [],
  ai_job: report.ai_processed_at
    ? {
        id: 'job1',
        report_id: report.id,
        requested_by: citizenId,
        status: 'completed',
        attempts: 1,
        lease_expires_at: null,
        result: { is_waste_related: true, category: report.ai_category, severity: report.ai_severity, description: report.ai_description },
        error_code: null,
        created_at: '2026-12-03T10:00:00Z',
        updated_at: '2026-12-03T10:00:05Z',
      }
    : null,
  ...(isCitizen ? {} : { report: { ...report, reporter_display_name: 'Asha K' } }),
})

const adminDetail = (report) => ({ ...detailFor(report, false), report: { ...report, reporter_display_name: 'Asha K' } })

function json(route, body) {
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })
}

async function mockSupabase(route) {
  const url = route.request().url()
  const method = route.request().method()

  if (url.includes('/auth/v1/token')) {
    return json(route, { session: null }) // no-op refresh; local session stays
  }

  if (url.includes('/rest/v1/rpc/')) {
    const fn = url.split('/rpc/')[1].split('?')[0]
    const body = route.request().postDataJSON() ?? {}
    if (fn === 'get_my_reports') {
      const page = body.p_page ?? 1
      const size = body.p_page_size ?? 25
      const items = reports.slice((page - 1) * size, page * size)
      return json(route, { items, total: 27, page, page_size: size })
    }
    if (fn === 'get_my_report_detail') {
      const r = reports.find((x) => x.id === body.p_report_id) ?? reports[0]
      return json(route, detailFor(r, true))
    }
    if (fn === 'admin_list_reports') {
      const page = body.p_page ?? 1
      const size = body.p_page_size ?? 25
      const items = reports.slice((page - 1) * size, page * size)
      return json(route, { items, total: 13, page, page_size: size })
    }
    if (fn === 'admin_get_report') {
      const r = reports.find((x) => x.id === body.p_report_id) ?? reports[0]
      return json(route, adminDetail(r))
    }
    if (fn === 'admin_get_overview') {
      return json(route, {
        counts: { total: 27, pending: 6, assigned: 3, in_progress: 2, resolved: 14, rejected: 2 },
        awaiting_review: [reports[0], reports[2], reports[4]],
        recently_updated: [reports[1], reports[3], reports[5]],
        prioritized: [reports[2], reports[4]],
        open_review_requests: [
          { id: 'q-1', report_id: reports[3].id, reason: 'There is still waste near the corner.', status: 'open', created_at: '2026-12-05T09:00:00Z' },
          { id: 'q-2', report_id: reports[1].id, reason: null, status: 'open', created_at: '2026-12-04T09:00:00Z' },
        ],
        open_review_requests_total: 2,
      })
    }
    if (fn === 'admin_get_map_reports') {
      return json(route, reports.filter((r) => r.latitude && r.longitude).slice(0, 12))
    }
    if (fn === 'admin_list_user_roles') {
      return json(route, [
        { email: 'admin@example.com', display_name: 'Municipal Admin', suspended: false },
        { email: 'warden2@example.com', display_name: 'Second Warden', suspended: false },
      ])
    }
    if (fn === 'admin_team_suggestions' || fn === 'adminTeamSuggestions') {
      return json(route, [])
    }
    return json(route, [])
  }

  if (url.includes('/rest/v1/profiles')) {
    return json(route, [makeProfile(citizenId, 'Asha K', 'citizen')])
  }
  if (url.includes('/rest/v1/reports')) {
    return json(route, [])
  }

  if (url.includes('/storage/v1/object/sign/')) {
    if (method === 'POST') return json(route, { signedURL: url.replace(SB + '/storage/v1/', '') + '?token=fake' })
    return route.fulfill({ status: 200, contentType: 'image/png', body: url.includes('after') ? png2 : png1 })
  }

  return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
}

/* ---- screenshot matrix ---- */
const routes = {
  '01-landing': { path: '/', auth: null },
  '02-signin': { path: '/signin', auth: null },
  '03-signup': { path: '/signup', auth: null },
  '04-home': { path: '/home', auth: 'citizen' },
  '05-report-new': { path: '/report/new', auth: 'citizen' },
  '06-my-reports': { path: '/reports', auth: 'citizen' },
  '07-report-detail': { path: `/reports/${reports[0].id}`, auth: 'citizen' },
  '08-profile': { path: '/profile', auth: 'citizen' },
  '09-admin-overview': { path: '/admin', auth: 'admin' },
  '10-admin-reports': { path: '/admin/reports', auth: 'admin' },
  '11-admin-report-detail': { path: `/admin/reports/${reports[0].id}`, auth: 'admin' },
  '12-admin-map': { path: '/admin/map', auth: 'admin' },
  '13-admin-account': { path: '/admin/account', auth: 'admin' },
}

// Fluid sweep: intermediate widths instead of a fixed device checklist.
const viewports = [
  { name: 'w340', width: 340, height: 760 },
  { name: 'w480', width: 480, height: 820 },
  { name: 'w620', width: 620, height: 900 },
  { name: 'w760', width: 760, height: 980 },
  { name: 'w900', width: 900, height: 820 },
  { name: 'w1100', width: 1100, height: 800 },
  { name: 'w1400', width: 1400, height: 840 },
  { name: 'w1700', width: 1700, height: 900 },
  { name: 'land844', width: 844, height: 390, only: ['05-report-new', '12-admin-map'] },
]

async function main() {
  const preview = spawn('node_modules/.bin/vite', ['preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort', '--bypassLock'], {
    cwd: root,
    stdio: 'ignore',
    detached: true,
  })
  await waitForServer()

  try {
    const browser = await chromium.launch()

    for (const vp of viewports) {
      for (const [key, cfg] of Object.entries(routes)) {
        if (vp.only && !vp.only.includes(key)) continue
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
        await context.route('**/*', (route) => {
          const url = route.request().url()
          if (url.startsWith(SB)) return mockSupabase(route)
          return route.continue()
        })
        if (cfg.auth) {
          const userId = cfg.auth === 'admin' ? adminId : citizenId
          const email = cfg.auth === 'admin' ? 'admin@example.com' : 'asha@example.com'
          const role = cfg.auth === 'admin' ? 'admin' : 'citizen'
          await context.addInitScript(
            ([tokenKey, session, ref]) => {
              localStorage.setItem(tokenKey, JSON.stringify(session))
              localStorage.setItem(`sb-${ref}-auth-token-code-verifier`, 'none')
              window.__NW_PROFILE = { ref }
            },
            [`sb-test-project-auth-token`, makeSession(userId, email), 'test-project'],
          )
          // Serve the admin/citizen profile based on the session role.
          await context.route('**/rest/v1/profiles*', (route) =>
            json(route, [makeProfile(userId, role === 'admin' ? 'Municipal Admin' : 'Asha K', role)]),
          )
        }
        const page = await context.newPage()
        // Stable captures: exercise the prefers-reduced-motion path so
        // entrance animations never appear mid-flight in stitched shots.
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page
          .goto(BASE + cfg.path, { waitUntil: 'domcontentloaded', timeout: 30_000 })
          .catch(() => {})
        await page.waitForTimeout(1800)
        try {
          await page.screenshot({ path: path.join(outDir, `${vp.name}-${key}.png`), fullPage: false })
        } catch (err) {
          console.log(`shot ${vp.name}-${key} viewport failed: ${err.message.split('\n')[0]}`)
        }
        // Full page without stitching artifacts: resize the viewport to the
        // content height instead of using fullPage (headless-shell stitching
        // blanks out tall overflow-x:auto regions).
        const contentH = await page.evaluate(() => document.documentElement.scrollHeight)
        const tall = Math.min(Math.max(contentH, vp.height), 3800)
        await page.setViewportSize({ width: vp.width, height: tall })
        await page.waitForTimeout(400)
        try {
          await page.screenshot({ path: path.join(outDir, `${vp.name}-${key}-full.png`), fullPage: false })
        } catch (err) {
          console.log(`shot ${vp.name}-${key}-full failed: ${err.message.split('\n')[0]}`)
        }
        await page.setViewportSize({ width: vp.width, height: vp.height })
        await context.close()
        console.log(`shot ${vp.name}-${key}`)
      }
    }

    await browser.close()
    console.log('done ->', outDir)
  } finally {
    try {
      process.kill(-preview.pid)
    } catch {
      /* already gone */
    }
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
