import { useState } from 'react'
import { formatDate } from '../../lib/dates'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { env } from '../../lib/env'
import { AppError } from '../../lib/errors'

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
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<CleanupResult | null>(null)
  const [cleanupError, setCleanupError] = useState<AppError | null>(null)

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
        <p className="support">Administrator account details and housekeeping.</p>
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
