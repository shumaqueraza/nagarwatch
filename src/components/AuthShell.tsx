import { useState, type ReactNode } from 'react'
import { Eye, EyeOff, Clock3, ImageOff, LockKeyhole } from 'lucide-react'
import { statusIconSvg } from '../lib/mapIcons'
import { STATUS_LABELS } from '../lib/status'
import type { StatusId } from '../lib/types'

function BrandMark() {
  return (
    <span className="brand">
      <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#1d261b" />
        <rect x="0.5" y="0.5" width="63" height="63" rx="15.5" fill="none" stroke="#354233" />
        <path d="M32 12c-9 6-14 13-14 21a14 14 0 0 0 28 0c0-8-5-15-14-21z" fill="#c2e0b0" />
        <path d="M32 20v26M32 30l-7-5M32 38l8-6" stroke="#0a0f0b" strokeWidth="3" strokeLinecap="round" fill="none" />
      </svg>
      NagarWatch
    </span>
  )
}

const BRAND_POINTS = [
  {
    icon: LockKeyhole,
    title: 'Private by default',
    body: 'Reports and photos are visible only to you and the municipal team.',
  },
  {
    icon: ImageOff,
    title: 'Photos stay on your device first',
    body: 'Compressed in the browser, location metadata removed before upload.',
  },
  {
    icon: Clock3,
    title: 'Every step is recorded',
    body: 'From pending to resolved, each change lands on a public timeline.',
  },
]

function StatusTrack() {
  const track: StatusId[] = ['pending', 'assigned', 'in_progress', 'resolved']
  return (
    <div className="chip-track" aria-hidden="true">
      {track.map((s, i) => (
        <div className={`hp-track-row${i === 1 ? ' hp-active' : ''}`} key={s}>
          <span className={`map-marker map-marker-${s}`}>
            <span dangerouslySetInnerHTML={{ __html: statusIconSvg(s) }} />
          </span>
          <b>{STATUS_LABELS[s]}</b>
        </div>
      ))}
    </div>
  )
}

/**
 * Split authentication layout: oversized brand panel on desktop, compact
 * single column on mobile. Dark claymorphism surfaces.
 */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="auth-shell">
      <div className="auth-brand">
        <BrandMark />
        <div>
          <p className="auth-brand-word">
            Report it. Watch it <span>get fixed.</span>
          </p>
          <div className="auth-brand-list">
            {BRAND_POINTS.map((p) => (
              <li key={p.title}>
                <p.icon aria-hidden="true" size={19} />
                <div>
                  <strong>{p.title}</strong>
                  {p.body}
                </div>
              </li>
            ))}
          </div>
          <div className="auth-brand-visual">
            <StatusTrack />
          </div>
        </div>
      </div>
      <div className="auth-panel-wrap">
        <div className="only-mobile" style={{ marginBottom: 'var(--s6)' }}>
          <BrandMark />
        </div>
        <div style={{ marginBottom: 'var(--s6)' }}>
          <h1 style={{ fontSize: 'clamp(1.9rem, 5vw, 2.4rem)' }}>{title}</h1>
          {subtitle && <p style={{ marginTop: 'var(--s2)', fontSize: 'var(--fs-2)', color: 'var(--ink-2)' }}>{subtitle}</p>}
        </div>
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
