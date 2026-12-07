import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogIn, ShieldCheck, UserRound } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { authErrorMessage, validateEmail } from '../../lib/validation'
import { AuthShell, PasswordField } from '../../components/AuthShell'
import { getDemoAccounts, type DemoAccount } from '../../lib/demoAccounts'

export function SignInPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [demoBusy, setDemoBusy] = useState<DemoAccount['id'] | null>(null)
  const [demoError, setDemoError] = useState<string | null>(null)
  const demoAccounts = getDemoAccounts()

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const emailError = validateEmail(email)
    if (emailError) {
      setError(emailError)
      return
    }
    setError(null)
    setBusy(true)
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    setBusy(false)
    if (signInError) {
      setError(authErrorMessage(signInError.message))
      return
    }
    navigate('/home', { replace: true })
  }

  const signInDemo = async (account: DemoAccount) => {
    setDemoBusy(account.id)
    setDemoError(null)
    setNotice(null)
    const { error: demoSignInError } = await supabase.auth.signInWithPassword({
      email: account.email,
      password: account.password,
    })
    setDemoBusy(null)
    if (demoSignInError) {
      setDemoError(
        'This demo account is not available right now. Try the form above, or try again in a moment.',
      )
      return
    }
    navigate(account.id === 'admin' ? '/admin' : '/home', { replace: true })
  }

  const resetPassword = async () => {
    const emailError = validateEmail(email)
    if (emailError) {
      setError(emailError)
      return
    }
    setError(null)
    setBusy(true)
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim())
    setBusy(false)
    if (resetError) {
      setError(authErrorMessage(resetError.message))
      return
    }
    setNotice('If that address is registered, a reset link is on its way. Check your email.')
  }

  return (
    <AuthShell title="Sign in" subtitle="Follow your reports or get back to the queue.">
      {notice && (
        <div role="status" className="banner banner-success">
          <div className="banner-body">{notice}</div>
        </div>
      )}
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={error ? true : undefined}
            required
          />
        </div>
        <PasswordField
          id="password"
          label="Password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        {error && (
          <p className="error-text" role="alert" style={{ marginTop: 0 }}>
            {error}
          </p>
        )}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </form>
      <p className="small" style={{ marginTop: 'var(--s3)' }}>
        <button type="button" className="linklike" onClick={() => void resetPassword()} disabled={busy}>
          Forgot your password?
        </button>
      </p>

      {demoAccounts.length > 0 && (
        <section className="demo-access" aria-labelledby="demo-heading">
          <div className="demo-access-head">
            <span className="demo-kicker">Evaluation</span>
            <h2 id="demo-heading">Try a demo account</h2>
            <p>One click, no setup. Both accounts load sample content only.</p>
          </div>
          <div className="demo-list">
            {demoAccounts.map((account) => {
              const Icon = account.id === 'admin' ? ShieldCheck : UserRound
              const isBusy = demoBusy === account.id
              return (
                <button
                  key={account.id}
                  type="button"
                  className="demo-card"
                  onClick={() => void signInDemo(account)}
                  disabled={demoBusy !== null}
                >
                  <span className="demo-icon" aria-hidden="true">
                    <Icon size={19} />
                  </span>
                  <span className="demo-copy">
                    <strong>{account.label}</strong>
                    <span>{isBusy ? 'Signing in…' : account.summary}</span>
                    <code>{account.email}</code>
                  </span>
                  <span className="demo-arrow" aria-hidden="true">
                    <LogIn size={17} />
                  </span>
                </button>
              )
            })}
          </div>
          {demoError && (
            <p className="error-text" role="alert">
              {demoError}
            </p>
          )}
          <p className="demo-note">
            The demo administrator is an ordinary administrator: it can manage
            reports but cannot change account roles. Set <code>VITE_DEMO_LOGIN=false</code>{' '}
            to hide this panel.
          </p>
        </section>
      )}

      <hr className="divider" />
      <p className="small muted">
        New here? <Link to="/signup">Create an account</Link>
      </p>
    </AuthShell>
  )
}
