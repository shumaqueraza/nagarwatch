import { useState, type FormEvent } from 'react'
import { validateDisplayName, DISPLAY_NAME_MAX } from '../../lib/validation'
import { supabase } from '../../lib/supabase'
import { toAppError } from '../../lib/errors'
import { useAuth } from '../../context/AuthContext'
import { formatDate } from '../../lib/dates'

/** Minimal profile: display name, own email, account info, sign out. */
export function ProfilePage() {
  const { profile, session, refreshProfile, signOut } = useAuth()
  const [name, setName] = useState(profile?.display_name ?? '')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const email = session?.user?.email ?? 'Not available'

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const check = validateDisplayName(name)
    if (check) {
      setError(check)
      return
    }
    setSaving(true)
    setError(null)
    setSaved(false)
    const { error: updateError } = await supabase.auth.updateUser({
      data: { display_name: name.trim() },
    })
    if (!updateError) {
      // RLS restricts this to the caller's own row; the role column is not
      // writable by clients (column-level grant).
      await supabase.from('profiles').update({ display_name: name.trim() }).eq('id', profile!.id)
      await refreshProfile()
      setSaved(true)
    } else {
      setError(toAppError(updateError).message)
    }
    setSaving(false)
  }

  if (!profile) return null

  return (
    <>
      <div className="page-header">
        <h1>Profile</h1>
        <p className="support">Your account details. Your email is private to you.</p>
      </div>

      <div className="card">
        <h2 style={{ fontSize: 'var(--h3)' }}>Display name</h2>
        <form onSubmit={save} noValidate>
          <div className="field">
            <label htmlFor="display-name">Shown to the municipal team on your reports</label>
            <input
              id="display-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setSaved(false)
              }}
              maxLength={DISPLAY_NAME_MAX}
            />
          </div>
          {error && (
            <p className="error-text" role="alert">
              {error}
            </p>
          )}
          {saved && (
            <p role="status" className="small" style={{ color: 'var(--ok-green)', fontWeight: 600 }}>
              Display name saved.
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save name'}
          </button>
        </form>
      </div>

      <div className="card">
        <h2 style={{ fontSize: 'var(--h3)' }}>Account</h2>
        <dl className="meta-list" style={{ marginTop: 'var(--s3)' }}>
          <div className="meta-row">
            <dt>Email</dt>
            <dd>{email}</dd>
          </div>
          <div className="meta-row">
            <dt>Account type</dt>
            <dd>Citizen</dd>
          </div>
          <div className="meta-row">
            <dt>Member since</dt>
            <dd>{formatDate(profile.created_at)}</dd>
          </div>
        </dl>
      </div>

      <div className="card">
        <h2 style={{ fontSize: 'var(--h3)' }}>Sign out</h2>
        <p className="small muted" style={{ margin: 'var(--s2) 0 var(--s3)' }}>
          You can sign back in any time with your email and password.
        </p>
        <button type="button" className="btn btn-ghost-danger" onClick={() => void signOut()}>
          Sign out
        </button>
      </div>
    </>
  )
}
