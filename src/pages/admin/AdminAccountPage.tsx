import { useEffect, useState } from 'react'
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

/** Administrator account page: identity, sign out, storage housekeeping. */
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
          setRoleError(err instanceof AppError ? err : new AppError('NETWORK', 'We could not load administrators. Please try again.'))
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
      const result = await adminSetUserRole(email, targetRole)
      setRoleNotice(result.changed ? `${result.email} is now ${result.role}.` : `${result.email} already has that role.`)
      if (result.changed) setRoleEmail('')
      setAdmins(await adminListUserRoles())
    } catch (err) {
      setRoleError(err instanceof AppError ? err : new AppError('NETWORK', 'We could not reach the server. Check your connection and try again.'))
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
      setCleanupError(err instanceof AppError ? err : new AppError('NETWORK', 'We could not reach the server. Check your connection and try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="page-header">
        <h1>Account</h1>
      </div>

      <div className="card">
        <h2 style={{ fontSize: 'var(--h3)' }}>Signed in as</h2>
        <dl className="meta-list" style={{ marginTop: 'var(--s3)' }}>
          <div className="meta-row">
            <dt>Display name</dt>
            <dd>{profile?.display_name ?? '-'}</dd>
          </div>
          <div className="meta-row">
            <dt>Email</dt>
            <dd>{session?.user?.email ?? '-'}</dd>
          </div>
          <div className="meta-row">
            <dt>Role</dt>
            <dd>Administrator</dd>
          </div>
          <div className="meta-row">
            <dt>Member since</dt>
            <dd>{formatDate(profile?.created_at)}</dd>
          </div>
        </dl>
      </div>

      <div className="card" style={{ marginTop: 'var(--s3)' }}>
        <h2 style={{ fontSize: 'var(--h3)' }}>Access control</h2>
        <p className="small muted" style={{ margin: 'var(--s2) 0 var(--s3)' }}>
          Promote or remove administrators by email. Authorization is enforced by the
          database: only a super administrator can change roles, super admin accounts
          cannot be modified here, and every change is written to an audit log.
        </p>

        {!isSuperAdmin && (
          <p className="small muted" style={{ marginBottom: 'var(--s4)' }}>
            Role changes are managed by the super administrator.
          </p>
        )}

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
          {isSuperAdmin ? (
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
          ) : (
            <div className="inline-actions">
              <button type="submit" className="btn btn-primary btn-sm" disabled>
                Make admin
              </button>
              <button type="button" className="btn btn-secondary btn-sm" disabled>
                Remove admin
              </button>
            </div>
          )}
        </form>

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
          <p className="small" role="status" style={{ marginTop: 'var(--s3)' }}>
            {roleNotice}
          </p>
        )}
      </div>

      <div className="card" style={{ marginTop: 'var(--s3)' }}>
        <h2 style={{ fontSize: 'var(--h3)' }}>Storage cleanup</h2>
        <p className="small muted" style={{ margin: 'var(--s2) 0 var(--s3)' }}>
          Storage uploads and database writes are separate operations. If a
          citizen&apos;s connection failed between uploading a photo and
          attaching it, an unreferenced object can remain in the private
          bucket. This tool scans up to 200 user folders per run and removes
          objects that no report row references. Run it again if it reports
          remaining folders.
        </p>
        <button type="button" className="btn btn-secondary" onClick={() => void runCleanup()} disabled={busy}>
          {busy ? 'Scanning…' : 'Run cleanup scan'}
        </button>
        {cleanupError && (
          <p className="error-text" role="alert" style={{ marginTop: 'var(--s3)' }}>
            {cleanupError.message}
          </p>
        )}
        {result && (
          <div role="status" style={{ marginTop: 'var(--s3)' }}>
            <p className="small">
              Scanned {result.scanned_report_folders} report folder(s); deleted{' '}
              {result.deleted.length} orphaned object(s); {result.user_folders_remaining} folder(s) left for a
              follow-up run.
            </p>
            {result.warnings.length > 0 && (
              <details>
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
      </div>

      <div className="card" style={{ marginTop: 'var(--s3)' }}>
        <h2 style={{ fontSize: 'var(--h3)' }}>Sign out</h2>
        <button
          type="button"
          className="btn btn-ghost-danger"
          style={{ marginTop: 'var(--s3)' }}
          onClick={() => void signOut()}
        >
          Sign out
        </button>
      </div>
    </>
  )
}
