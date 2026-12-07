import { useState, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Clock3, ImageOff, LockKeyhole } from 'lucide-react'
import { statusIconSvg } from '../lib/mapIcons'
import { STATUS_LABELS } from '../lib/status'
import type { StatusId } from '../lib/types'

function BrandMark() {
  return (
    <span className="brand">
      <svg width="26" height="26" viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="14" fill="#1d2620" />
        <rect x="0.5" y="0.5" width="63" height="63" rx="13.5" fill="none" stroke="#323c31" />
        <path d="M32 12c-9 6-14 13-14 21a14 14 0 0 0 28 0c0-8-5-15-14-21z" fill="#a9cf9e" />
        <path d="M32 20v26M32 30l-7-5M32 38l8-6" stroke="#0c120e" strokeWidth="3" strokeLinecap="round" fill="none" />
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

function StatusPreview() {
  const track: StatusId[] = ['pending', 'assigned', 'in_progress', 'resolved']
  return (
    <div className="hp-track" aria-hidden="true">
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
 * Split authentication layout: brand + reassurance panel on desktop, compact
 * single column on mobile. Dark claymorphism surfaces.
 */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="auth-shell">
      <div className="auth-brand">
        <BrandMark />
        <div>
          <div className="auth-brand-list">
            {BRAND_POINTS.map((p) => (
              <li key={p.title}>
                <p.icon aria-hidden="true" size={18} />
                <div>
                  <strong>{p.title}</strong>
                  {p.body}
                </div>
              </li>
            ))}
          </div>
          <div className="auth-brand-visual">
            <StatusPreview />
          </div>
        </div>
      </div>
      <div className="auth-panel-wrap">
        <div className="only-mobile" style={{ marginBottom: 'var(--s5)' }}>
          <BrandMark />
        </div>
        <div className="page-header" style={{ marginBottom: 'var(--s5)' }}>
          <h1 style={{ fontSize: 'clamp(1.75rem, 5vw, 2.25rem)' }}>{title}</h1>
          {subtitle && <p className="support" style={{ fontSize: 'var(--text-m)' }}>{subtitle}</p>}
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
          {visible ? <EyeOff aria-hidden="true" size={18} /> : <Eye aria-hidden="true" size={18} />}
        </button>
      </div>
      <span id={`${id}-status`} className="visually-hidden" aria-live="polite">
        {visible ? 'Password is visible' : 'Password is hidden'}
      </span>
    </div>
  )
}
