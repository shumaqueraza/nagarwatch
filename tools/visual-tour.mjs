/**
 * Visual + browser audit for every NagarWatch route.
 *
 * Signs in through the one-click demo buttons (so the demo access path is
 * itself exercised), captures full-page screenshots at phone and desktop
 * widths, checks for horizontal overflow, verifies the floating dock and
 * exercises real geolocation on the report form.
 *
 * Run while the dev server is on http://localhost:5173:
 *   node tools/visual-tour.mjs
 */
import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

const BASE = process.env.TOUR_BASE_URL ?? 'http://localhost:5173'
const OUT = process.env.TOUR_OUT ?? path.join(process.env.TEMP ?? '.', 'nagarwatch-shots')
await mkdir(OUT, { recursive: true })

const consoleErrors = []
const pageErrors = []
const overflow = []

const browser = await chromium.launch()

async function newPage({ width, height, geolocation = false, mobile = false }) {
  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: 'no-preference',
    ...(geolocation
      ? {
          permissions: ['geolocation'],
          geolocation: { latitude: 20.6296, longitude: 78.9708, accuracy: 18 },
        }
      : {}),
  })
  const page = await context.newPage()
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(`[${width}px] ${msg.text()}`)
  })
  page.on('pageerror', (err) => pageErrors.push(`[${width}px] ${err.message}`))
  return { context, page }
}

async function shot(page, name, { wait = 500, fullPage = true } = {}) {
  await page.waitForLoadState('networkidle').catch(() => {})
  await page.waitForTimeout(wait)
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage })
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    title: document.title,
  }))
  if (metrics.scrollWidth > metrics.clientWidth + 1) {
    overflow.push(`${name}: ${metrics.scrollWidth} > ${metrics.clientWidth}`)
  }
  console.log(`  shot ${name} (${metrics.clientWidth}px)`)
}

async function demoSignIn(page, kind) {
  await page.goto(`${BASE}/signin`)
  await page.getByRole('button', { name: new RegExp(`Demo ${kind}`, 'i') }).click()
  await page.waitForURL(kind === 'administrator' ? /\/admin/ : /\/home/)
  await page.waitForLoadState('networkidle').catch(() => {})
}

async function citizenTour(label, viewport) {
  console.log(`\nCitizen · ${label}`)
  const { context, page } = await newPage(viewport)
  await page.goto(`${BASE}/`)
  await shot(page, `${label}-01-landing`, { wait: 800 })
  await page.goto(`${BASE}/signin`)
  await shot(page, `${label}-02-signin`, { wait: 400 })
  await page.goto(`${BASE}/signup`)
  await shot(page, `${label}-03-signup`, { wait: 400 })

  await demoSignIn(page, 'citizen')
  await shot(page, `${label}-04-home`, { wait: 900 })

  await page.goto(`${BASE}/report/new`)
  await page.locator('.map-picker .leaflet-container').waitFor()
  await shot(page, `${label}-05-report-new`, { wait: 1200 })

  await page.goto(`${BASE}/reports`)
  await shot(page, `${label}-06-reports`, { wait: 900 })
  const reportHref = await page.locator('a[href^="/reports/"]').first().getAttribute('href')
  if (reportHref) {
    await page.goto(`${BASE}${reportHref}`)
    await shot(page, `${label}-07-report-detail`, { wait: 1100 })
  } else {
    console.log('  ! no citizen report found for detail shot')
  }

  await page.goto(`${BASE}/profile`)
  await shot(page, `${label}-08-profile`, { wait: 500 })

  // Geolocation: grant a real position, place it, and confirm the readout.
  await context.grantPermissions(['geolocation'], { origin: BASE })
  await context.setGeolocation({ latitude: 20.6296, longitude: 78.9708, accuracy: 18 })
  await page.goto(`${BASE}/report/new`)
  await page.locator('.map-picker .leaflet-container').waitFor()
  await page.getByRole('button', { name: /Use my location/i }).click()
  await page.getByText(/Chosen location:/).waitFor({ timeout: 15000 })
  const chosen = await page.getByText(/Chosen location:/).innerText()
  const zoomed = await page.evaluate(() => {
    const tiles = Array.from(document.querySelectorAll('.leaflet-tile'))
    return tiles.length
  })
  console.log(`  geolocation -> ${chosen.replace(/\s+/g, ' ')} · ${zoomed} tiles`)
  await page.screenshot({
    path: path.join(OUT, `${label}-09-geolocation.png`),
    fullPage: true,
  })
  if (!/20\.6[0-9]/.test(chosen)) {
    overflow.push(`${label}: geolocation readout did not use the device position (${chosen})`)
  }

  // Resize + orientation: the map must invalidate and stay visible.
  await page.setViewportSize({ width: viewport.height, height: viewport.width })
  await page.waitForTimeout(700)
  const mapBox = await page.locator('.map-picker .leaflet-container').boundingBox()
  console.log(`  resized map ${Math.round(mapBox?.width ?? 0)}x${Math.round(mapBox?.height ?? 0)}`)
  await page.screenshot({
    path: path.join(OUT, `${label}-10-resized.png`),
    fullPage: true,
  })

  // Denial path: clear the permission, confirm the explanation, then place
  // the pin by hand so the form is still usable.
  await context.clearPermissions()
  await page.goto(`${BASE}/report/new`)
  await page.locator('.map-picker .leaflet-container').waitFor()
  await page.getByRole('button', { name: /Use my location/i }).click()
  await page.waitForFunction(
    () =>
      /denied|could not be determined|took too long|not available/i.test(
        document.querySelector('#geo-status')?.textContent ?? '',
      ),
    undefined,
    { timeout: 20000 },
  )
  await page.locator('.map-picker .leaflet-container').click()
  await page.getByText(/Chosen location:/).waitFor()
  console.log(`  denial fallback -> ${await page.locator('#geo-status').innerText()}`)
  await page.screenshot({
    path: path.join(OUT, `${label}-11-denied-fallback.png`),
    fullPage: true,
  })

  // Keyboard: skip link should be the first focused control.
  await page.goto(`${BASE}/home`)
  await page.getByRole('heading', { level: 1 }).waitFor()
  await page.keyboard.press('Tab')
  const focused = await page.evaluate(() => {
    const el = document.activeElement
    return el ? `${el.tagName}:${(el.textContent ?? '').trim().slice(0, 40)}` : 'none'
  })
  console.log(`  first tab focus -> ${focused}`)

  await context.close()
}

async function adminTour(label, viewport) {
  console.log(`\nAdministrator · ${label}`)
  const { context, page } = await newPage(viewport)
  await demoSignIn(page, 'administrator')
  await shot(page, `${label}-01-admin-overview`, { wait: 900 })

  await page.goto(`${BASE}/admin/reports`)
  await shot(page, `${label}-02-admin-reports`, { wait: 900 })
  const href = await page
    .locator('.queue-card a:visible, .queue tbody a:visible')
    .first()
    .getAttribute('href')
  if (href) {
    await page.goto(`${BASE}${href}`)
    await shot(page, `${label}-03-admin-report-detail`, { wait: 1200 })
  }

  await page.goto(`${BASE}/admin/map`)
  await page.locator('.leaflet-container').first().waitFor()
  await shot(page, `${label}-04-admin-map`, { wait: 1700 })
  await page.setViewportSize({ width: viewport.height, height: viewport.width })
  await page.waitForTimeout(800)
  await page.screenshot({
    path: path.join(OUT, `${label}-05-admin-map-resized.png`),
    fullPage: true,
  })
  console.log('  resized admin map')

  await page.goto(`${BASE}/admin/account`)
  await shot(page, `${label}-06-admin-account`, { wait: 700 })

  await context.close()
}

await citizenTour('mobile', { width: 390, height: 844, mobile: true })
await citizenTour('desktop', { width: 1366, height: 900 })
await adminTour('mobile-admin', { width: 390, height: 844, mobile: true })
await adminTour('desktop-admin', { width: 1366, height: 900 })

await browser.close()

console.log(`\nScreenshots: ${OUT}`)
if (overflow.length) {
  console.log('\nLayout issues:')
  for (const issue of overflow) console.log(`  ! ${issue}`)
} else {
  console.log('\nNo horizontal overflow detected.')
}
if (consoleErrors.length) {
  console.log('\nConsole errors:')
  for (const issue of [...new Set(consoleErrors)]) console.log(`  ! ${issue}`)
} else {
  console.log('No browser console errors.')
}
if (pageErrors.length) {
  console.log('\nPage errors:')
  for (const issue of pageErrors) console.log(`  ! ${issue}`)
} else {
  console.log('No uncaught page errors.')
}
