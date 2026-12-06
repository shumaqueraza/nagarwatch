import { Link } from 'react-router-dom'
import { ArrowRight, Check, EyeOff, LockKeyhole } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { CATEGORIES } from '../lib/categories'
import { categoryIconSvg } from '../lib/categoryIcons'
import { statusIconSvg } from '../lib/mapIcons'
import { STATUS_LABELS } from '../lib/status'
import { STATUS_IDS } from '../lib/types'

/** Public landing page. No incident browsing. The gallery shows real categories only. */
export function LandingPage() {
  const { isSignedIn, isAdmin } = useAuth()
  const destination = isAdmin ? '/admin' : '/home'

  return (
    <div className="landing">
      <section className="landing-hero">
        <div className="landing-hero-copy">
          <p className="hero-kicker">Civic waste reporting</p>
          <h1>
            Your neighbourhood, <span>cleaner</span>. One report at a time.
          </h1>
          <p className="hero-copy">
            Tell the municipal team what is wrong, where it is, and what it looks like.
            Then follow the fix from your phone.
          </p>
          <div className="landing-actions">
            {isSignedIn ? (
              <Link to={destination} className="btn btn-primary btn-lg">
                Go to your dashboard <ArrowRight size={18} aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link to="/signup" className="btn btn-primary btn-lg">
                  Create an account <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <Link to="/signin" className="btn btn-secondary btn-lg">
                  Sign in
                </Link>
              </>
            )}
          </div>
          <p className="hero-note">No phone number. No address form. About a minute.</p>
        </div>

        <div className="flow-card" aria-label="Report status flow">
          <p className="flow-label">What happens next</p>
          <ol className="flow-list">
            {STATUS_IDS.map((s, i) => (
              <li className={`flow-row flow-${s}`} key={s}>
                <span className="flow-num">{String(i + 1).padStart(2, '0')}</span>
                <span
                  className="flow-icon"
                  dangerouslySetInnerHTML={{ __html: statusIconSvg(s) }}
                />
                <span className="flow-name">{STATUS_LABELS[s]}</span>
                <span className="flow-mark" aria-hidden="true"><Check size={15} /></span>
              </li>
            ))}
          </ol>
          <p className="flow-foot">Every change is stamped on a public timeline for the reporter.</p>
        </div>
      </section>

      <section className="section" aria-labelledby="gallery-heading">
        <div className="section-heading">
          <div>
            <h2 id="gallery-heading">What can you report?</h2>
            <p className="support">Six real categories. Pick the closest match.</p>
          </div>
        </div>
        <div className="category-gallery">
          {CATEGORIES.map((c, i) => (
            <article className="gallery-card" key={c.id} style={{ animationDelay: `${i * 45}ms` }}>
              <span className="gallery-index">{String(i + 1).padStart(2, '0')}</span>
              <span className="gallery-icon" dangerouslySetInnerHTML={{ __html: categoryIconSvg(c.id) }} />
              <h3>{c.label}</h3>
              <p>{c.hint}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="promise-heading">
        <div className="section-heading">
          <div>
            <h2 id="promise-heading">Built with boundaries</h2>
            <p className="support">Boring on purpose. Safe by default.</p>
          </div>
        </div>
        <div className="promise-grid">
          <article className="promise-card">
            <LockKeyhole aria-hidden="true" size={20} />
            <h3>Your reports stay yours</h3>
            <p>Citizens can only see their own reports. There is no public incident map.</p>
          </article>
          <article className="promise-card">
            <EyeOff aria-hidden="true" size={20} />
            <h3>Photos are private</h3>
            <p>Images are resized in your browser and stored in a private bucket.</p>
          </article>
          <article className="promise-card">
            <Check aria-hidden="true" size={20} />
            <h3>Nothing is automatic</h3>
            <p>AI, if used, only suggests. A person always confirms the outcome.</p>
          </article>
        </div>
      </section>

      <section className="landing-cta">
        <div>
          <h2>Ready when you are.</h2>
          <p>Submit a report, then watch it move from pending to resolved.</p>
        </div>
        <Link to={isSignedIn ? destination : '/signup'} className="btn btn-primary btn-lg">
          {isSignedIn ? 'Open dashboard' : 'Get started'} <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </section>
    </div>
  )
}
