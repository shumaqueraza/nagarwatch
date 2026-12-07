#!/usr/bin/env node
/** Debug probe: load pages against the mocked backend, dump console errors. */
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const BASE = 'http://127.0.0.1:4173'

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

const preview = spawn('node_modules/.bin/vite', ['preview', '--host', '127.0.0.1', '--port', '4173', '--strictPort', '--bypassLock'], {
  cwd: root, stdio: 'ignore', detached: true,
})
await waitForServer()

const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
context.route('**/*', (route) => {
  const url = route.request().url()
  if (url.includes('supabase')) return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' })
  return route.continue()
})
const page = await context.newPage()
page.on('console', (m) => console.log('[console]', m.type(), m.text().slice(0, 300)))
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 500)))
page.on('requestfailed', (r) => console.log('[requestfailed]', r.url().slice(0, 120), r.failure()?.errorText))

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' })
await page.waitForTimeout(1500)
console.log('landing body text:', (await page.locator('body').innerText()).slice(0, 200))
console.log('landing html head:', (await page.content()).slice(0, 400))

await browser.close()
try { process.kill(-preview.pid) } catch {}
process.exit(0)
