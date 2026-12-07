import { Link } from 'react-router-dom'
import { BrandMark } from './BrandMark'
import { FloatingDock } from './FloatingDock'
import { ADMIN_DOCK_ITEMS, CITIZEN_DOCK_ITEMS } from '../lib/navigation'
import type { ReactNode } from 'react'

function BrandLink({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="brand" aria-label="NagarWatch home">
      <BrandMark />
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
          <BrandLink />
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
          <BrandLink to="/home" />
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
          <BrandLink to="/admin" />
        </div>
      </header>
      <main id="main-content" className="admin-main">
        {children}
      </main>
      <FloatingDock items={ADMIN_DOCK_ITEMS} label="Admin" />
    </div>
  )
}
