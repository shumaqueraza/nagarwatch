import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { authErrorMessage, validateEmail } from '../../lib/validation'
import { AuthShell, PasswordField } from '../../components/AuthShell'

export function SignInPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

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
      <hr className="divider" />
      <p className="small muted">
        New here? <Link to="/signup">Create an account</Link>
      </p>
    </AuthShell>
  )
}
