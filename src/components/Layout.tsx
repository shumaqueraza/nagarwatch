import { Link } from 'react-router-dom'
import { FloatingDock } from './FloatingDock'
import { ADMIN_DOCK_ITEMS, CITIZEN_DOCK_ITEMS } from '../lib/navigation'
import type { ReactNode } from 'react'

function BrandMark({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="brand" aria-label="NagarWatch home">
      <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#1d261b" />
        <rect x="0.5" y="0.5" width="63" height="63" rx="15.5" fill="none" stroke="#354233" />
        <path d="M32 12c-9 6-14 13-14 21a14 14 0 0 0 28 0c0-8-5-15-14-21z" fill="#c2e0b0" />
        <path d="M32 20v26M32 30l-7-5M32 38l8-6" stroke="#0a0f0b" strokeWidth="3" strokeLinecap="round" fill="none" />
      </svg>
      NagarWatch
    </Link>
  )
}

/** Public shell: floating clay nav pill. No app dock. */
export function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="public-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <div className="landing-nav">
        <div className="landing-nav-inner">
          <BrandMark />
          <div className="landing-nav-actions">
            <Link to="/signin" className="btn btn-secondary btn-sm">
              Sign in
            </Link>
            <Link to="/signup" className="btn btn-primary btn-sm">
              Get started
            </Link>
          </div>
        </div>
      </div>
      <main id="main-content" className="public-main">
        {children}
      </main>
    </div>
  )
}

/** Citizen shell: centered page, one dock on every screen size. */
export function CitizenLayout({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <BrandMark to="/home" />
        </div>
      </header>
      <main id="main-content" className="page">
        {children}
      </main>
      <FloatingDock items={CITIZEN_DOCK_ITEMS} label="Primary" />
    </div>
  )
}

/** Admin shell: centered wide page, one dock on every screen size. */
export function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="admin-body">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="topbar">
        <div className="topbar-inner wide">
          <BrandMark to="/admin" />
        </div>
      </header>
      <main id="main-content" className="admin-main">
        {children}
      </main>
      <FloatingDock items={ADMIN_DOCK_ITEMS} label="Admin" />
    </div>
  )
}
