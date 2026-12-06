import { Link } from 'react-router-dom'
import { FloatingDock } from './FloatingDock'
import { ThemeToggle } from './ThemeToggle'
import { ADMIN_DOCK_ITEMS, CITIZEN_DOCK_ITEMS } from '../lib/navigation'
import { useAuth } from '../context/AuthContext'
import type { ReactNode } from 'react'

function BrandMark({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="brand" aria-label="NagarWatch home">
      <svg width="26" height="26" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="var(--green-800)" />
        <path d="M32 12c-9 6-14 13-14 21a14 14 0 0 0 28 0c0-8-5-15-14-21z" fill="var(--on-primary)" />
        <path d="M32 20v26M32 30l-7-5M32 38l8-6" stroke="var(--green-800)" strokeWidth="3" strokeLinecap="round" fill="none" />
      </svg>
      NagarWatch
    </Link>
  )
}

/** Public shell for the landing page. No app dock. */
export function PublicLayout({ children }: { children: ReactNode }) {
  const { isSignedIn, isAdmin } = useAuth()

  return (
    <div className="public-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <BrandMark />
          <ThemeToggle />
          {isSignedIn ? (
            <Link to={isAdmin ? '/admin' : '/home'} className="btn btn-secondary btn-sm">
              Dashboard
            </Link>
          ) : (
            <>
              <Link to="/signin" className="btn btn-secondary btn-sm">Sign in</Link>
              <Link to="/signup" className="btn btn-primary btn-sm">Get started</Link>
            </>
          )}
        </div>
      </header>
      <main id="main-content" className="public-main">
        {children}
      </main>
    </div>
  )
}

/** Citizen shell: centered page, one dock on every screen size. */
export function CitizenLayout({ children }: { children: ReactNode }) {
  const { profile } = useAuth()

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <BrandMark to="/home" />
          <ThemeToggle />
          <span className="small muted only-desktop" style={{ order: 3 }}>
            {profile?.display_name}
          </span>
        </div>
      </header>
      <main id="main-content" className="page">
        {children}
      </main>
      <FloatingDock items={CITIZEN_DOCK_ITEMS} label="Primary" />
    </div>
  )
}

/** Admin shell: centered page, one dock on every screen size. */
export function AdminLayout({ children }: { children: ReactNode }) {
  const { profile } = useAuth()

  return (
    <div className="admin-body">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <BrandMark to="/admin" />
          <ThemeToggle />
          <span className="small muted only-desktop" style={{ order: 3 }}>
            {profile?.display_name}
          </span>
        </div>
      </header>
      <main id="main-content" className="admin-main">
        {children}
      </main>
      <FloatingDock items={ADMIN_DOCK_ITEMS} label="Admin" />
    </div>
  )
}
