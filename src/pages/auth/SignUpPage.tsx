import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { authErrorMessage, validateDisplayName, validateEmail, validatePassword } from '../../lib/validation'
import { AuthShell, PasswordField } from '../../components/AuthShell'

export function SignUpPage() {
  const navigate = useNavigate()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string; password?: string }>({})
  const [error, setError] = useState<string | null>(null)
  const [needsConfirmation, setNeedsConfirmation] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errors: typeof fieldErrors = {
      name: validateDisplayName(displayName) ?? undefined,
      email: validateEmail(email) ?? undefined,
      password: validatePassword(password) ?? undefined,
    }
    if (errors.name || errors.email || errors.password) {
      setFieldErrors(errors)
      return
    }
    setFieldErrors({})
    setError(null)
    setBusy(true)
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { display_name: displayName.trim() },
        emailRedirectTo: `${window.location.origin}/signin`,
      },
    })
    setBusy(false)
    if (signUpError) {
      setError(authErrorMessage(signUpError.message))
      return
    }
    if (!data.session) {
      setNeedsConfirmation(true)
      return
    }
    navigate('/home', { replace: true })
  }

  if (needsConfirmation) {
    return (
      <AuthShell title="Check your email">
        <div role="status" className="banner banner-info">
          <div className="banner-body">
            <strong>We sent a confirmation link to {email.trim()}.</strong>
            Open it on this device, then sign in to continue.
          </div>
        </div>
        <p>
          <Link to="/signin">Back to sign in</Link>
        </p>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Create an account" subtitle="One account, your reports, your timeline.">
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="name">Display name</label>
          <input
            id="name"
            type="text"
            autoComplete="name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            aria-invalid={fieldErrors.name ? true : undefined}
            aria-describedby={fieldErrors.name ? 'name-error' : undefined}
            required
          />
          {fieldErrors.name && (
            <p className="error-text" id="name-error" role="alert">
              {fieldErrors.name}
            </p>
          )}
        </div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={fieldErrors.email ? true : undefined}
            aria-describedby={fieldErrors.email ? 'email-error' : undefined}
            required
          />
          {fieldErrors.email && (
            <p className="error-text" id="email-error" role="alert">
              {fieldErrors.email}
            </p>
          )}
        </div>
        <PasswordField
          id="password"
          label="Password"
          autoComplete="new-password"
          value={password}
          onChange={setPassword}
          hint="At least 8 characters."
          describedBy={fieldErrors.password ? 'password-error' : undefined}
          invalid={!!fieldErrors.password}
        />
        {fieldErrors.password && (
          <p className="error-text" id="password-error" role="alert" style={{ marginTop: 0 }}>
            {fieldErrors.password}
          </p>
        )}
        {error && (
          <p className="error-text" role="alert" style={{ marginTop: 0 }}>
            {error}
          </p>
        )}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Creating account…' : 'Create account'}
          </button>
        </div>
      </form>
      <hr className="divider" />
      <p className="small muted">
        Already have an account? <Link to="/signin">Sign in</Link>
      </p>
    </AuthShell>
  )
}
