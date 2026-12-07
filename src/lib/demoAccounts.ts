/**
 * Demo access for evaluation and hackathon judging.
 *
 * These accounts are ordinary product accounts created through the public
 * signup flow. The demo administrator is an ordinary administrator — it can
 * manage reports but cannot change roles, matching the database hierarchy.
 *
 * Set VITE_DEMO_LOGIN=false in the build environment to remove the panel.
 * Override the addresses/passwords with VITE_DEMO_* variables if needed.
 * Never point these at real citizen or municipal accounts.
 */
export interface DemoAccount {
  id: 'citizen' | 'admin'
  label: string
  email: string
  password: string
  summary: string
}

const DEMO_PASSWORD = 'NagarWatchDemo#2026'

export function getDemoAccounts(): DemoAccount[] {
  if (import.meta.env.VITE_DEMO_LOGIN === 'false') return []
  return [
    {
      id: 'citizen',
      label: 'Demo citizen',
      email: import.meta.env.VITE_DEMO_CITIZEN_EMAIL || 'demo.citizen@nagarwatch.app',
      password: import.meta.env.VITE_DEMO_CITIZEN_PASSWORD || DEMO_PASSWORD,
      summary: 'Report a problem, follow its timeline, and ask for a re-review.',
    },
    {
      id: 'admin',
      label: 'Demo administrator',
      email: import.meta.env.VITE_DEMO_ADMIN_EMAIL || 'demo.admin@nagarwatch.app',
      password: import.meta.env.VITE_DEMO_ADMIN_PASSWORD || DEMO_PASSWORD,
      summary: 'Triage the queue, assign a crew, resolve reports and open the incident map.',
    },
  ]
}
