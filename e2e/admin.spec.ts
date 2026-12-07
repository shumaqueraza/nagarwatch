import { CREDENTIALS_PRESENT, expect, SKIP_REASON, signIn, test } from './helpers'

test.skip(!CREDENTIALS_PRESENT, SKIP_REASON)

/**
 * Administrator journeys (PRD K2 scenarios 6-8, 11, 15, 17, 19) and the
 * mobile dock acceptance checks (J4, K2-20).
 */
test.describe('administrator journeys', () => {
  const adminEmail = process.env.E2E_ADMIN_EMAIL ?? ''
  const adminPassword = process.env.E2E_ADMIN_PASSWORD ?? ''

  test('K2-6+7: admin sees the queue, assigns a team and moves status', async ({ page }) => {
    await signIn(page, adminEmail, adminPassword)
    await expect(page).toHaveURL(/\/admin/)

    // Overview shows real counts only (D3.1)
    await expect(page.getByText('Total reports')).toBeVisible()
    await expect(
      page.getByRole('list', { name: 'Report counts' }).getByText('Pending review'),
    ).toBeVisible()

    await page.getByRole('link', { name: 'Reports' }).first().click()
    await page.locator('.queue-card a:visible, .queue tbody a:visible').first().click()

    // Assign a team and move pending -> assigned
    await page.getByLabel('Assigned team').fill('Ward 1 E2E Crew')
    await page.getByRole('button', { name: 'Save details' }).click()
    await expect(page.getByText(/Saving|Saved|updated/).first()).toBeVisible()

    await page.getByRole('button', { name: 'Assigned', exact: true }).click()
    await page.getByRole('button', { name: /Assign and set status/ }).click()
    await expect(page.getByText('Assigned', { exact: true }).first()).toBeVisible()
  })

  test('K2-15: concurrent admin edits produce a conflict banner, not silent overwrite', async ({ page, context }) => {
    await signIn(page, adminEmail, adminPassword)
    await page.goto('/admin/reports')
    await page.locator('.queue-card a:visible, .queue tbody a:visible').first().click()
    const reportUrl = page.url()

    // Second tab opens the same report (simulating another admin).
    const page2 = await context.newPage()
    await page2.goto(reportUrl)
    // Make sure the second tab has finished its first load before the first
    // tab writes, otherwise it would fetch the already-updated version.
    await expect(page2.locator('.overline')).toContainText('version')

    // Tab 1 saves a detail change.
    await page.getByLabel('Assigned team').fill('Tab One Crew')
    const firstSave = page.waitForResponse(
      (r) => r.url().includes('/rpc/admin_update_report') && r.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Save details' }).click()
    await firstSave
    await expect(page.getByRole('button', { name: 'Save details' })).toBeEnabled()

    // Tab 2 (stale version) tries to save: a conflict banner must appear.
    await page2.getByLabel('Assigned team').fill('Tab Two Crew')
    await page2.getByRole('button', { name: 'Save details' }).click()
    await expect(page2.getByRole('alert')).toContainText(/changed while you were editing/)
    await page2.close()
  })

  test('K2-19: admin map shows markers with legend and attribution', async ({ page }) => {
    await signIn(page, adminEmail, adminPassword)
    await page.goto('/admin/map')
    await expect(page.getByRole('heading', { name: 'Incident map' })).toBeVisible()
    await expect(page.locator('.leaflet-container').first()).toBeVisible()
    // OSM attribution must be visible (F5)
    await expect(page.locator('.leaflet-control-attribution')).toContainText('OpenStreetMap')
  })

  test('K2-17: citizen cannot open admin routes', async ({ page }) => {
    await signIn(page, process.env.E2E_CITIZEN_EMAIL ?? '', process.env.E2E_CITIZEN_PASSWORD ?? '')
    await page.goto('/admin/reports')
    // Redirected away from the admin area by the route guard (UI layer).
    await expect(page).not.toHaveURL(/\/admin/)
  })
})

test.describe('responsive navigation (J4, K2-20)', () => {
  test('mobile dock labels are visible and do not cover form actions', async ({ page }) => {
    await page.goto('/signin')
    // The dock is only rendered for signed-in users; check the citizen shell
    // after signing in if credentials exist, else verify auth page has no
    // covering chrome. Skip without credentials is handled globally.
    test.skip(
      !process.env.E2E_CITIZEN_EMAIL,
      'requires E2E_CITIZEN_EMAIL',
    )
    await signIn(page, process.env.E2E_CITIZEN_EMAIL ?? '', process.env.E2E_CITIZEN_PASSWORD ?? '')
    await page.goto('/report/new')

    const dock = page.getByRole('navigation', { name: 'Primary' })
    await expect(dock).toBeVisible()
    // Every dock item has a visible text label (never icon-only).
    for (const label of ['Home', 'My reports', 'Report', 'Profile']) {
      await expect(dock.getByRole('link', { name: label, exact: true })).toBeVisible()
    }

    // The submit action must be fully visible above the dock (K2-20):
    const submit = page.getByRole('button', { name: 'Submit report' })
    await submit.scrollIntoViewIfNeeded()
    const submitBox = await submit.boundingBox()
    const dockBox = await dock.boundingBox()
    expect(submitBox).not.toBeNull()
    expect(dockBox).not.toBeNull()
    expect(submitBox!.y + submitBox!.height).toBeLessThanOrEqual(dockBox!.y + 1)
  })

  test('desktop widths keep the single floating dock (no duplicate navigation)', async ({ page }) => {
    test.skip(!process.env.E2E_CITIZEN_EMAIL, 'requires E2E_CITIZEN_EMAIL')
    await page.setViewportSize({ width: 1366, height: 900 })
    await signIn(page, process.env.E2E_CITIZEN_EMAIL ?? '', process.env.E2E_CITIZEN_PASSWORD ?? '')
    await page.goto('/home')
    // Exactly one dock, visible and labelled, on desktop.
    const dock = page.getByRole('navigation', { name: 'Primary' })
    await expect(dock).toBeVisible()
    await expect(page.locator('.dock-wrap')).toHaveCount(1)
    await expect(dock.getByRole('link', { name: 'Report', exact: true })).toBeVisible()
  })
})
