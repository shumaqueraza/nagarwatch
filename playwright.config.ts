import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests for the principal NagarWatch journeys.
 *
 * The E2E suite needs a real, configured Supabase project (it exercises
 * auth, database RPCs and storage). It is therefore env-gated:
 *   - E2E_BASE_URL      app under test (default http://localhost:5173)
 *   - E2E_CITIZEN_EMAIL / E2E_CITIZEN_PASSWORD   an existing citizen account
 *   - E2E_ADMIN_EMAIL   / E2E_ADMIN_PASSWORD    an existing admin account
 * If the credentials are absent, every test reports a single clear skip
 * message instead of failing. See SETUP_GUIDE.md for how to run them.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'html' : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'retain-on-failure',
    viewport: { width: 390, height: 844 }, // mobile-first default
  },
  projects: [
    { name: 'mobile-chrome', use: { ...devices['Pixel 7'] } },
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'npm run dev -- --port 5173 --strictPort',
        url: 'http://localhost:5173',
        reuseExistingServer: true,
        timeout: 60_000,
      },
})
