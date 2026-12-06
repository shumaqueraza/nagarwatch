import { Link, NavLink } from 'react-router-dom'
import { FloatingDock } from './FloatingDock'
import { ADMIN_DOCK_ITEMS, CITIZEN_DOCK_ITEMS, type DockItem } from '../lib/navigation'
import { useAuth } from '../context/AuthContext'
import type { ReactNode } from 'react'

function BrandMark() {
  return (
    <Link to="/" className="brand" aria-label="NagarWatch home">
      <svg width="26" height="26" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="var(--green-800)" />
        <path d="M32 12c-9 6-14 13-14 21a14 14 0 0 0 28 0c0-8-5-15-14-21z" fill="#ffffff" />
        <path d="M32 20v26M32 30l-7-5M32 38l8-6" stroke="var(--green-800)" strokeWidth="3" strokeLinecap="round" fill="none" />
      </svg>
      NagarWatch
    </Link>
  )
}

function TopNav({ items }: { items: DockItem[] }) {
  return (
    <nav className="topnav" aria-label="Primary">
      {items
        .filter((i) => !i.primary)
        .map((item) => (
          <NavLink key={item.to} to={item.to} end={item.end} className="nav-link">
            {item.label}
          </NavLink>
        ))}
      <Link to="/report/new" className="btn btn-primary btn-sm">
        Report a problem
      </Link>
    </nav>
  )
}

/** Citizen shell: top bar + desktop top navigation + mobile floating dock. */
export function CitizenLayout({ children }: { children: ReactNode }) {
  const { profile } = useAuth()

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <header className="topbar">
        <div className="topbar-inner">
          <BrandMark />
          <span className="small muted only-desktop" style={{ marginLeft: 'auto', order: 3 }}>
            {profile?.display_name}
          </span>
          <div className="only-desktop">
            <TopNav items={CITIZEN_DOCK_ITEMS} />
          </div>
        </div>
      </header>
      <main id="main-content" className="page">
        {children}
      </main>
      <div className="only-mobile">
        <FloatingDock items={CITIZEN_DOCK_ITEMS} label="Primary" />
      </div>
    </div>
  )
}

/** Administrator shell: left sidebar on desktop, labeled dock on mobile. */
export function AdminLayout({ children }: { children: ReactNode }) {
  const { profile, signOut } = useAuth()

  return (
    <div className="admin-body">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <aside className="sidebar">
        <BrandMark />
        <nav aria-label="Admin">
          {ADMIN_DOCK_ITEMS.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end}>
              <item.icon aria-hidden="true" />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-footer">
          <p className="small muted" style={{ margin: 0 }}>
            Signed in as
            <br />
            <strong>{profile?.display_name}</strong>
          </p>
          <button
            type="button"
            className="btn btn-secondary btn-sm btn-block"
            style={{ marginTop: 'var(--s3)' }}
            onClick={() => void signOut()}
          >
            Sign out
          </button>
        </div>
      </aside>
      <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <header className="topbar only-mobile">
          <div className="topbar-inner">
            <BrandMark />
          </div>
        </header>
        <main id="main-content" className="admin-main">
          {children}
        </main>
        <div className="only-mobile">
          <FloatingDock items={ADMIN_DOCK_ITEMS} label="Admin" />
        </div>
      </div>
    </div>
  )
}
