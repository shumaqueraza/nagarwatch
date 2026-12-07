import { Link } from 'react-router-dom'
import { BrandMark } from './BrandMark'
import { FloatingDock } from './FloatingDock'
import { ADMIN_DOCK_ITEMS, CITIZEN_DOCK_ITEMS } from '../lib/navigation'
import { useAuth } from '../context/AuthContext'
import type { ReactNode } from 'react'

function BrandLink({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="brand" aria-label="NagarWatch home">
      <BrandMark />
      NagarWatch
    </Link>
  )
}

/**
 * Public shell: a quiet brand bar and sign-in actions. The landing page owns
 * its own composition; there is no second navigation once inside the app.
 */
export function PublicLayout({ children }: { children: ReactNode }) {
  const { isSignedIn, isAdmin } = useAuth()
  return (
    <div className="public-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <div className="landing-nav">
        <div className="landing-nav-inner">
          <BrandLink />
          <div className="landing-nav-actions">
            {isSignedIn ? (
              <Link to={isAdmin ? '/admin' : '/home'} className="btn btn-primary btn-sm">
                Open workspace
              </Link>
            ) : (
              <>
                <Link to="/signin" className="btn btn-quiet btn-sm">
                  Sign in
                </Link>
                <Link to="/signup" className="btn btn-primary btn-sm">
                  Report a problem
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
      <main id="main-content" className="public-main">
        {children}
      </main>
    </div>
  )
}

/** Citizen shell: one centred column and one floating dock, at every width. */
export function CitizenLayout({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <BrandLink to="/home" />
          <span className="topbar-note">Citizen</span>
        </div>
      </header>
      <main id="main-content" className="page">
        {children}
      </main>
      <FloatingDock items={CITIZEN_DOCK_ITEMS} label="Primary" />
    </div>
  )
}

/** Admin shell: a wider working canvas, same single dock. */
export function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <div className="admin-body">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="topbar">
        <div className="topbar-inner wide">
          <BrandLink to="/admin" />
          <span className="topbar-note">Municipal console</span>
        </div>
      </header>
      <main id="main-content" className="admin-main">
        {children}
      </main>
      <FloatingDock items={ADMIN_DOCK_ITEMS} label="Admin" />
    </div>
  )
}
