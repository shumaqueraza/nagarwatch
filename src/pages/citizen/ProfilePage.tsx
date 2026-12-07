import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Check, LogOut, ShieldCheck } from 'lucide-react'
import { validateDisplayName, DISPLAY_NAME_MAX } from '../../lib/validation'
import { supabase } from '../../lib/supabase'
import { toAppError } from '../../lib/errors'
import { useAuth } from '../../context/AuthContext'
import { formatDate } from '../../lib/dates'

/**
 * Citizen profile as an identity sheet: who you are on the left, the one
 * editable fact and account housekeeping on the right.
 */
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

  const initial = (profile.display_name?.trim() || email).slice(0, 1).toUpperCase()

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">Your account</p>
          <h1>Profile</h1>
        </div>
        <Link to="/reports" className="btn btn-secondary btn-sm">
          My reports <ArrowUpRight size={15} aria-hidden="true" />
        </Link>
      </div>

      <section className="identity-hero" aria-label="Account summary">
        <span className="monogram" aria-hidden="true">{initial}</span>
        <div>
          <h2>{profile.display_name || 'Your profile'}</h2>
          <p className="meta">{email}</p>
        </div>
        <div className="identity-facts">
          <span>
            <ShieldCheck size={16} aria-hidden="true" /> Citizen account
          </span>
          <span>Since {formatDate(profile.created_at)}</span>
        </div>
      </section>

      <div className="profile-grid">
        <section className="panel" aria-labelledby="name-heading">
          <p className="section-kicker">Editable detail</p>
          <h2 id="name-heading" style={{ fontSize: 'var(--fs-h3)', fontFamily: 'var(--font)', fontWeight: 800 }}>
            Display name
          </h2>
          <p className="hint" style={{ marginTop: 'var(--s2)' }}>
            This is the name the municipal team sees next to your reports. Your
            email address is never shown to other citizens.
          </p>
          <form onSubmit={save} noValidate style={{ marginTop: 'var(--s4)' }}>
            <div className="field">
              <label htmlFor="display-name">Display name</label>
              <input
                id="display-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  setSaved(false)
                }}
                maxLength={DISPLAY_NAME_MAX}
                autoComplete="name"
              />
            </div>
            {error && (
              <p className="error-text" role="alert">
                {error}
              </p>
            )}
            {saved && (
              <p
                role="status"
                className="small"
                style={{ color: 'var(--resolved)', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 6 }}
              >
                <Check size={16} aria-hidden="true" /> Display name saved.
              </p>
            )}
            <div className="form-actions row">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save name'}
              </button>
              {saved && (
                <Link to="/home" className="btn btn-quiet btn-sm">
                  Back to dashboard
                </Link>
              )}
            </div>
          </form>
        </section>

        <aside className="stack">
          <section className="panel panel--well" aria-labelledby="account-heading">
            <p className="section-kicker">On record</p>
            <h2 id="account-heading" style={{ fontSize: 'var(--fs-h3)', fontFamily: 'var(--font)', fontWeight: 800 }}>
              Account
            </h2>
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
          </section>

          <section className="panel" aria-labelledby="signout-heading">
            <h2
              id="signout-heading"
              style={{ fontSize: 'var(--fs-h3)', fontFamily: 'var(--font)', fontWeight: 800 }}
            >
              Sign out
            </h2>
            <p className="hint" style={{ marginTop: 'var(--s2)' }}>
              You can sign back in any time with your email and password.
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
