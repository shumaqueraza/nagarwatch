import { spawn } from 'node:child_process'
import { chromium } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
const BASE = 'http://127.0.0.1:4173'
// reuse the mock from qa-shots by importing pieces inline (copy minimal)
const reports = Array.from({ length: 13 }, (_, i) => ({
  id: `a1b2c3d${i + 1}-1111-4111-8111-11111111111${i % 10}`,
  category: ['overflowing_bin','illegal_dumping','uncollected_waste','open_burning','blocked_drain','other'][i % 6],
  status: ['pending','assigned','in_progress','resolved','rejected'][i % 5],
  severity: [null,'low','medium','high'][i % 4],
  latitude: 12.97, longitude: 77.59, landmark: i % 3 ? 'Near the bus stop' : null,
  assigned_team: i % 2 ? 'Ward 3 Crew' : null, photo_path: null,
  description: i % 2 ? 'Bin has not been emptied since Friday.' : null,
  created_at: `2026-12-0${(i % 6) + 1}T08:00:00Z`, updated_at: '2026-12-02T13:30:00Z', last_public_update_at: '2026-12-02T13:30:00Z', version: 2,
}))
const preview = spawn('node_modules/.bin/vite', ['preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort', '--bypassLock'], { cwd: process.cwd(), stdio: 'ignore', detached: true })
for (let i = 0; i < 40; i++) { try { const r = await fetch(BASE); if (r.ok) break } catch {} await new Promise(r => setTimeout(r, 300)) }
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 1366, height: 768 } })
context.route('**/*', (route) => {
  const url = route.request().url()
  if (url.includes('supabase')) {
    if (url.includes('/rest/v1/rpc/admin_list_reports')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: reports, total: 13, page: 1, page_size: 25 }) })
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  }
  return route.continue()
})
await context.addInitScript(() => {
  localStorage.setItem('sb-test-project-auth-token', JSON.stringify({
    access_token: 'x', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600,
    refresh_token: 'r', user: { id: '22222222-2222-2222-2222-222222222222', email: 'admin@example.com', aud: 'authenticated', role: 'authenticated', app_metadata: { provider: 'email' }, user_metadata: { display_name: 'Admin' }, created_at: '2026-11-01T09:00:00Z' },
  }))
})
await context.route('**/rest/v1/profiles*', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([{ id: '22222222-2222-2222-2222-222222222222', display_name: 'Admin', role: 'admin', suspended_at: null }]) }))
const page = await context.newPage()
await page.emulateMedia({ reducedMotion: 'reduce' })
await page.goto(BASE + '/admin/reports', { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(1800)
await page.screenshot({ path: 'tools/qa-shots/probe-viewport.png', fullPage: false })
const rect = await page.evaluate(() => {
  const el = document.querySelector('.table-wrap')
  const r = el.getBoundingClientRect()
  return { top: r.top + window.scrollY, height: r.height, width: r.width, scrollH: document.documentElement.scrollHeight, innerH: window.innerHeight }
})
console.log(JSON.stringify(rect))
await browser.close()
try { process.kill(-preview.pid) } catch {}
process.exit(0)
