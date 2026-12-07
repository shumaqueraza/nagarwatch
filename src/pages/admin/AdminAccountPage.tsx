import { useEffect, useState } from 'react'
import { HardDrive, LogOut, ShieldCheck, UserCog } from 'lucide-react'
import { formatDate } from '../../lib/dates'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { env } from '../../lib/env'
import { AppError } from '../../lib/errors'
import { adminListUserRoles, adminSetUserRole, type AdminRoleEntry } from '../../lib/api/admin'

interface CleanupResult {
  mode: 'sweep'
  scanned_report_folders: number
  user_folders_remaining: number
  deleted: string[]
  warnings: string[]
}

/**
 * Administrator account console: identity, role hierarchy and storage
 * housekeeping. Role controls render only for a super administrator, and the
 * database enforces the same rule regardless of what the client shows.
 */
export function AdminAccountPage() {
  const { profile, session, signOut } = useAuth()
  const isSuperAdmin = profile?.role === 'super_admin'
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<CleanupResult | null>(null)
  const [cleanupError, setCleanupError] = useState<AppError | null>(null)
  const [admins, setAdmins] = useState<AdminRoleEntry[]>([])
  const [roleEmail, setRoleEmail] = useState('')
  const [roleBusy, setRoleBusy] = useState(false)
  const [roleError, setRoleError] = useState<AppError | null>(null)
  const [roleNotice, setRoleNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    void adminListUserRoles()
      .then((list) => {
        if (active) setAdmins(list)
      })
      .catch((err) => {
        if (active) {
          setRoleError(
            err instanceof AppError
              ? err
              : new AppError('NETWORK', 'We could not load administrators. Please try again.'),
          )
        }
      })
    return () => {
      active = false
    }
  }, [])

  const changeRole = async (email: string, targetRole: 'citizen' | 'admin') => {
    setRoleBusy(true)
    setRoleError(null)
    setRoleNotice(null)
    try {
      const outcome = await adminSetUserRole(email, targetRole)
      setRoleNotice(
        outcome.changed
          ? `${outcome.email} is now ${outcome.role}.`
          : `${outcome.email} already has that role.`,
      )
      if (outcome.changed) setRoleEmail('')
      setAdmins(await adminListUserRoles())
    } catch (err) {
      setRoleError(
        err instanceof AppError
          ? err
          : new AppError('NETWORK', 'We could not reach the server. Check your connection and try again.'),
      )
    } finally {
      setRoleBusy(false)
    }
  }

  const runCleanup = async () => {
    setBusy(true)
    setCleanupError(null)
    setResult(null)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const token = sessionData.session?.access_token
      const res = await fetch(`${env.supabaseUrl}/functions/v1/cleanup-report-images`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ sweep: true }),
      })
      const payload = (await res.json()) as CleanupResult | { error: { code: string; message: string } }
      if (!res.ok || 'error' in payload) {
        const err = (payload as { error: { code: string; message: string } }).error
        throw new AppError(err?.code ?? 'INTERNAL', err?.message ?? 'The cleanup could not run. Please try again.')
      }
      setResult(payload as CleanupResult)
    } catch (err) {
      setCleanupError(
        err instanceof AppError
          ? err
          : new AppError('NETWORK', 'We could not reach the server. Check your connection and try again.'),
      )
    } finally {
      setBusy(false)
    }
  }

  const email = session?.user?.email ?? ''
  const initial = (profile?.display_name?.trim() || email || 'A').slice(0, 1).toUpperCase()

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">Municipal console · account</p>
          <h1>Account</h1>
        </div>
        <span className="topbar-note">{isSuperAdmin ? 'Super admin' : 'Administrator'}</span>
      </div>

      <section className="identity-hero" aria-label="Signed-in administrator">
        <span className="monogram" aria-hidden="true">{initial}</span>
        <div>
          <h2>{profile?.display_name || 'Administrator'}</h2>
          <p className="meta">{email}</p>
        </div>
        <div className="identity-facts">
          <span>
            <ShieldCheck size={16} aria-hidden="true" />
            {isSuperAdmin ? 'Super administrator' : 'Administrator'}
          </span>
          <span>Since {formatDate(profile?.created_at)}</span>
        </div>
      </section>

      <div className="account-grid">
        <section className="panel" aria-labelledby="access-heading">
          <div className="cluster" style={{ justifyContent: 'space-between' }}>
            <div>
              <p className="section-kicker">Role hierarchy</p>
              <h2
                id="access-heading"
                style={{ fontSize: 'var(--fs-h3)', fontFamily: 'var(--font)', fontWeight: 800 }}
              >
                Access control
              </h2>
            </div>
            <UserCog aria-hidden="true" size={22} style={{ color: 'var(--sage-deep)' }} />
          </div>

          <p className="hint" style={{ marginTop: 'var(--s2)' }}>
            Authorization is enforced by the database. Only a super administrator
            can change roles, super admin accounts are immutable here, and every
            change is written to an audit log.
          </p>

          {isSuperAdmin ? (
            <form
              className="role-form"
              onSubmit={(e) => {
                e.preventDefault()
                void changeRole(roleEmail, 'admin')
              }}
            >
              <div className="field">
                <label htmlFor="role-email">Email address</label>
                <input
                  id="role-email"
                  type="email"
                  value={roleEmail}
                  onChange={(e) => setRoleEmail(e.target.value)}
                  placeholder="person@example.com"
                  autoComplete="off"
                />
              </div>
              <div className="inline-actions">
                <button type="submit" className="btn btn-primary btn-sm" disabled={roleBusy || !roleEmail.trim()}>
                  Make admin
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={roleBusy || !roleEmail.trim()}
                  onClick={() => void changeRole(roleEmail, 'citizen')}
                >
                  Remove admin
                </button>
              </div>
            </form>
          ) : (
            <div className="panel panel--well" style={{ marginTop: 'var(--s4)' }}>
              <p className="small" style={{ margin: 0, fontWeight: 700 }}>
                Role changes are managed by the super administrator.
              </p>
              <p className="hint" style={{ marginTop: 'var(--s2)' }}>
                You can review the current team below, but promotion and removal
                are restricted at the database level.
              </p>
            </div>
          )}

          {admins.length > 0 && (
            <ul className="role-list" aria-label="Current administrators">
              {admins.map((entry) => {
                const isSelf = entry.email.toLowerCase() === (session?.user?.email ?? '').toLowerCase()
                const isSuper = entry.role === 'super_admin'
                const canRemove = isSuperAdmin && !isSelf && !isSuper
                return (
                  <li className="role-row" key={entry.email}>
                    <span className="role-email">
                      {entry.email}
                      {entry.display_name ? ` · ${entry.display_name}` : ''}
                      {entry.suspended ? ' (suspended)' : ''}
                    </span>
                    <span className="inline-actions">
                      {isSuper && <span className="badge tone-resolved">Super admin</span>}
                      {isSelf && !isSuper && <span className="badge tone-pending">You</span>}
                      {canRemove && (
                        <button
                          type="button"
                          className="btn btn-ghost-danger btn-sm"
                          disabled={roleBusy}
                          onClick={() => void changeRole(entry.email, 'citizen')}
                        >
                          Remove
                        </button>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>
          )}

          {roleError && (
            <p className="error-text" role="alert" style={{ marginTop: 'var(--s3)' }}>
              {roleError.message}
            </p>
          )}
          {roleNotice && (
            <p className="small" role="status" style={{ marginTop: 'var(--s3)', fontWeight: 700 }}>
              {roleNotice}
            </p>
          )}
        </section>

        <aside className="stack">
          <section className="panel panel--well" aria-labelledby="storage-heading">
            <div className="cluster" style={{ justifyContent: 'space-between' }}>
              <div>
                <p className="section-kicker">Housekeeping</p>
                <h2
                  id="storage-heading"
                  style={{ fontSize: 'var(--fs-h3)', fontFamily: 'var(--font)', fontWeight: 800 }}
                >
                  Storage cleanup
                </h2>
              </div>
              <HardDrive aria-hidden="true" size={20} style={{ color: 'var(--ink-2)' }} />
            </div>
            <p className="hint" style={{ marginTop: 'var(--s2)' }}>
              Uploads and database writes are separate. If a connection failed
              between uploading a photo and attaching it, an unreferenced object
              can remain. This scans up to 200 user folders per run and removes
              objects no report row references.
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: 'var(--s3)' }}
              onClick={() => void runCleanup()}
              disabled={busy}
            >
              {busy ? 'Scanning…' : 'Run cleanup scan'}
            </button>
            {cleanupError && (
              <p className="error-text" role="alert" style={{ marginTop: 'var(--s3)' }}>
                {cleanupError.message}
              </p>
            )}
            {result && (
              <div role="status" style={{ marginTop: 'var(--s3)' }}>
                <p className="small" style={{ margin: 0 }}>
                  Scanned {result.scanned_report_folders} report folder(s); deleted{' '}
                  {result.deleted.length} orphaned object(s); {result.user_folders_remaining}{' '}
                  folder(s) left for a follow-up run.
                </p>
                {result.warnings.length > 0 && (
                  <details style={{ marginTop: 'var(--s2)' }}>
                    <summary className="small" style={{ cursor: 'pointer' }}>
                      {result.warnings.length} warning(s)
                    </summary>
                    <ul className="small muted" style={{ marginTop: 'var(--s2)' }}>
                      {result.warnings.slice(0, 50).map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </details>
                )}
              </div>
            )}
          </section>

          <section className="panel" aria-labelledby="signout-heading">
            <h2
              id="signout-heading"
              style={{ fontSize: 'var(--fs-h3)', fontFamily: 'var(--font)', fontWeight: 800 }}
            >
              Sign out
            </h2>
            <p className="hint" style={{ marginTop: 'var(--s2)' }}>
              End this console session on the shared device.
            </p>
            <button
              type="button"
              className="btn btn-ghost-danger"
              style={{ marginTop: 'var(--s3)' }}
              onClick={() => void signOut()}
            >
              <LogOut size={17} aria-hidden="true" /> Sign out
            </button>
          </section>
        </aside>
      </div>
    </>
  )
}
