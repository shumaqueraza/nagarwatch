import { useState, type ReactNode } from 'react'
import { Eye, EyeOff, Clock3, ImageOff, LockKeyhole } from 'lucide-react'
import { BrandMark } from './BrandMark'
import { statusIconSvg } from '../lib/mapIcons'
import { STATUS_LABELS } from '../lib/status'
import type { StatusId } from '../lib/types'

const BRAND_POINTS = [
  {
    icon: LockKeyhole,
    title: 'Private by default',
    body: 'Only you and the municipal team can see your reports and photos.',
  },
  {
    icon: ImageOff,
    title: 'Photos cleaned before upload',
    body: 'Compressed on your device and stripped of location metadata.',
  },
  {
    icon: Clock3,
    title: 'Every step is recorded',
    body: 'Pending, assigned, in progress, resolved — the timeline is yours.',
  },
]

function StatusTrack() {
  const track: StatusId[] = ['pending', 'assigned', 'in_progress', 'resolved']
  return (
    <div className="auth-track" aria-hidden="true">
      {track.map((s, i) => (
        <div className={`auth-track-step${i === 1 ? ' is-current' : ''}`} key={s}>
          <span className="auth-track-dot">
            <span dangerouslySetInnerHTML={{ __html: statusIconSvg(s) }} />
          </span>
          <span>{STATUS_LABELS[s]}</span>
          {i === 0 && <small>done</small>}
          {i === 1 && <small>now</small>}
        </div>
      ))}
    </div>
  )
}

/**
 * Split authentication composition: a warm clay panel carrying the product
 * promise on one side, a quiet raised sheet holding the form on the other.
 * Collapses to a single column without losing the brand mark.
 */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="auth-shell">
      <aside className="auth-brand">
        <div>
          <BrandMark size={34} />
          <p className="auth-brand-word">
            Report it. Watch it <span>get fixed.</span>
          </p>
          <ul className="auth-brand-list">
            {BRAND_POINTS.map((p) => (
              <li key={p.title}>
                <p.icon aria-hidden="true" size={19} />
                <div>
                  <strong>{p.title}</strong>
                  {p.body}
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="auth-brand-visual">
          <StatusTrack />
        </div>
      </aside>
      <div className="auth-panel-wrap">
        <div className="only-mobile" style={{ marginBottom: 'var(--s6)' }}>
          <span className="brand">
            <BrandMark />
            NagarWatch
          </span>
        </div>
        <header style={{ marginBottom: 'var(--s6)' }}>
          <p className="eyebrow" style={{ marginBottom: 'var(--s2)' }}>NagarWatch account</p>
          <h1>{title}</h1>
          {subtitle && <p className="lede" style={{ marginTop: 'var(--s2)', fontSize: 'var(--fs-2)' }}>{subtitle}</p>}
        </header>
        {children}
      </div>
    </div>
  )
}

/** Password input with an accessible show/hide control. */
export function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
  describedBy,
  invalid,
  required = true,
  hint,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  autoComplete: string
  describedBy?: string
  invalid?: boolean
  required?: boolean
  hint?: string
}) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p className="hint" style={{ marginTop: 0 }}>{hint}</p>}
      <div className="password-row">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={[describedBy, `${id}-status`].filter(Boolean).join(' ') || undefined}
          required={required}
        />
        <button
          type="button"
          className="password-toggle"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
        >
          {visible ? <EyeOff aria-hidden="true" size={19} /> : <Eye aria-hidden="true" size={19} />}
        </button>
      </div>
      <span id={`${id}-status`} className="visually-hidden" aria-live="polite">
        {visible ? 'Password is visible' : 'Password is hidden'}
      </span>
    </div>
  )
}
