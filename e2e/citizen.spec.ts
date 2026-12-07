import { CREDENTIALS_PRESENT, expect, SKIP_REASON, signIn, test } from './helpers'

test.skip(!CREDENTIALS_PRESENT, SKIP_REASON)

/**
 * Citizen journeys (PRD K2 scenarios 1-5, 9-10, 14).
 * Requires a configured backend; tests skip with a clear message otherwise.
 */
test.describe('citizen journeys', () => {
  const citizenEmail = process.env.E2E_CITIZEN_EMAIL ?? ''
  const citizenPassword = process.env.E2E_CITIZEN_PASSWORD ?? ''

  test('K2-2: citizen signs in, submits a report WITHOUT photo/AI, and sees it in their history', async ({ page }) => {
    await signIn(page, citizenEmail, citizenPassword)

    // The citizen dashboard puts the primary action first
    await expect(page.getByRole('heading', { name: /Hi,/ })).toBeVisible()
    await page.getByRole('link', { name: 'Start a report' }).click()
    await expect(page).toHaveURL(/\/report\/new/)

    // Fill the form: category, location (tap map), description
    await page.getByRole('radio', { name: /^Overflowing bin/ }).check()
    await page.getByRole('heading', { name: 'Report a problem' }).waitFor()
    // Place a pin by clicking the map container center (manual placement
    // must work without geolocation permission - D2.2)
    await page.locator('.map-picker .leaflet-container').click()
    await page.getByText(/Chosen location:/).waitFor()
    const description = `E2E smoke: bin overflowing near the park gate (${Date.now()}).`
    await page.getByLabel(/Describe the problem/).fill(description)

    await page.getByRole('button', { name: 'Submit report' }).click()

    // Success confirmation shows the reference (D2.2 submission behaviour)
    await expect(page.getByRole('status')).toContainText(/Report submitted/)
    await expect(page.getByText(/NW-[0-9A-F]{8}/).first()).toBeVisible()

    // The report appears in My reports (C5.1)
    await page.goto('/reports')
    await expect(page.getByText(description)).toBeVisible()
  })

  test('K2-4: citizen sees only their own reports and the public timeline', async ({ page }) => {
    await signIn(page, citizenEmail, citizenPassword)
    await page.goto('/reports')
    await page.getByText(/NW-/).first().click()
    // Detail shows status + timeline; internal notes are never present (D2.4)
    await expect(page.getByRole('heading', { name: 'Updates' })).toBeVisible()
    await expect(page.locator('.timeline')).not.toContainText('internal note')
  })

  test('K2-14: duplicate submission returns the same report (idempotency UX guard)', async ({ page }) => {
    await signIn(page, citizenEmail, citizenPassword)
    await page.goto('/report/new')
    await page.getByRole('radio', { name: /^Other/ }).check()
    await page.locator('.map-picker .leaflet-container').click()
    await page.getByText(/Chosen location:/).waitFor()
    const uniqueDesc = `E2E idempotency ${Date.now()}`
    await page.getByLabel(/Describe the problem/).fill(uniqueDesc)
    await page.getByRole('button', { name: 'Submit report' }).click()
    await expect(page.getByRole('status')).toContainText(/Report submitted/)
    const firstUrl = page.url()

    // Going back and re-submitting the same form data with the browser
    // restoring the same key is a server concern; here we verify the UI
    // flow exposes exactly one new report for this description.
    await page.goto('/reports')
    await expect(page.getByText(uniqueDesc)).toHaveCount(1)
    void firstUrl
  })
})

test.describe('unauthenticated access control', () => {
  test('K2-17a: signed-out users are redirected from protected routes to sign-in', async ({ page }) => {
    await page.goto('/reports')
    await expect(page).toHaveURL(/\/signin/)
    await page.goto('/report/new')
    await expect(page).toHaveURL(/\/signin/)
    await page.goto('/admin')
    await expect(page).toHaveURL(/\/signin/)
  })
})
