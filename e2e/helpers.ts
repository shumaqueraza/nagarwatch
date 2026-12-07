import { test as base, expect } from '@playwright/test'

/**
 * Shared E2E helpers. The suite requires a configured backend; without
 * credentials every test is skipped with one clear message (PRD K4: state
 * exactly what could not be executed rather than pretending it ran).
 */

export const CREDENTIALS_PRESENT =
  !!process.env.E2E_CITIZEN_EMAIL &&
  !!process.env.E2E_CITIZEN_PASSWORD &&
  !!process.env.E2E_ADMIN_EMAIL &&
  !!process.env.E2E_ADMIN_PASSWORD

export const SKIP_REASON =
  'E2E requires a configured Supabase backend and test accounts. ' +
  'Set E2E_CITIZEN_EMAIL, E2E_CITIZEN_PASSWORD, E2E_ADMIN_EMAIL, ' +
  'E2E_ADMIN_PASSWORD (see SETUP_GUIDE.md section "End-to-end tests").'

export const test = base.extend<{ skipWithoutCredentials: void }>({})

/** Sign in through the real UI. */
export async function signIn(page: import('@playwright/test').Page, email: string, password: string) {
  await page.goto('/signin')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).not.toHaveURL(/\/signin/)
}

export async function signOut(page: import('@playwright/test').Page) {
  const profileLink = page.getByRole('link', { name: 'Profile' }).first()
  if (await profileLink.count()) {
    await profileLink.click()
    await page.getByRole('button', { name: 'Sign out' }).click()
  } else {
    await page.getByRole('button', { name: 'Sign out' }).first().click()
  }
  await expect(page).toHaveURL(/\/signin/)
}

export { expect }
