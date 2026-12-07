import { Link } from 'react-router-dom'
import { ArrowRight, Check, Camera, EyeOff, LockKeyhole, MapPin } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { CATEGORIES } from '../lib/categories'
import { categoryIconSvg } from '../lib/categoryIcons'
import { statusIconSvg } from '../lib/mapIcons'
import { STATUS_LABELS } from '../lib/status'
import { STATUS_IDS } from '../lib/types'

/** Public landing page. Typography-led, no incident browsing, real statuses only. */
export function LandingPage() {
  const { isSignedIn, isAdmin } = useAuth()
  const destination = isAdmin ? '/admin' : '/home'
  const trackStatuses = STATUS_IDS.filter((s) => s !== 'rejected')

  return (
    <div className="landing">
      <section className="landing-hero">
        <p className="overline">Civic waste reporting</p>
        <h1>
          Report it.
          <br />
          Watch it <span>get fixed.</span>
        </h1>
        <p className="hero-copy">
          Point at the problem. The municipal team takes it from there, and you
          see every step.
        </p>
        <div className="landing-actions">
          {isSignedIn ? (
            <Link to={destination} className="btn btn-primary btn-xl">
              Open dashboard <ArrowRight size={20} aria-hidden="true" />
            </Link>
          ) : (
            <>
              <Link to="/signup" className="btn btn-primary btn-xl">
                Create an account <ArrowRight size={20} aria-hidden="true" />
              </Link>
              <Link to="/signin" className="btn btn-secondary btn-xl">
                Sign in
              </Link>
            </>
          )}
        </div>
        <p className="hero-note">No phone number. About a minute.</p>

        <div className="hero-stage" aria-label="Product preview: a report form and its status timeline">
          <div className="hero-stage-inner">
            <span className="hp-photo-chip">
              <Camera aria-hidden="true" /> Photo added
            </span>
            <div className="hp-frame">
              <div className="hp-top">
                <span className="hp-title">Overflowing bin</span>
                <span className="badge tone-pending">{STATUS_LABELS.pending}</span>
              </div>
              <div className="hp-photo" aria-hidden="true" />
              <div className="hp-fields" aria-hidden="true">
                <span className="hp-field">
                  <MapPin />
                  Near the bus stop
                </span>
              </div>
              <div className="hp-btn">Submit report</div>
            </div>
            <div className="hp-status-chip">
              <div className="chip-track">
                {trackStatuses.map((s, i) => (
                  <div className={`hp-track-row${i === 1 ? ' hp-active' : ''}`} key={s}>
                    <span className={`map-marker map-marker-${s}`} aria-hidden="true">
                      <span dangerouslySetInnerHTML={{ __html: statusIconSvg(s) }} />
                    </span>
                    <b>{STATUS_LABELS[s]}</b>
                    {i === 0 && <span className="hp-when">done</span>}
                    {i === 1 && <span className="hp-when">now</span>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section" id="how" aria-labelledby="how-heading">
        <h2 id="how-heading" className="display" style={{ fontSize: 'var(--fs-h2)', marginBottom: 'var(--s5)' }}>
          How it works
        </h2>
        <div className="step-list">
          <div className="step-item">
            <span className="step-num" aria-hidden="true">1</span>
            <div>
              <h3>Pick a category</h3>
              <p>Six options cover the everyday cases.</p>
            </div>
          </div>
          <div className="step-item">
            <span className="step-num" aria-hidden="true">2</span>
            <div>
              <h3>Drop a pin</h3>
              <p>Tap the map, or use your location. Add a photo if it helps.</p>
            </div>
          </div>
          <div className="step-item">
            <span className="step-num" aria-hidden="true">3</span>
            <div>
              <h3>Follow the fix</h3>
              <p>Assigned, in progress, resolved. You see each step land.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section" id="categories" aria-labelledby="categories-heading">
        <h2 id="categories-heading" className="display" style={{ fontSize: 'var(--fs-h2)', marginBottom: 'var(--s5)' }}>
          What you can report
        </h2>
        <div className="chip-rail">
          {CATEGORIES.map((c) => (
            <span className="cat-chip" key={c.id}>
              <span className="gallery-icon" dangerouslySetInnerHTML={{ __html: categoryIconSvg(c.id) }} />
              {c.label}
            </span>
          ))}
        </div>
      </section>

      <section className="landing-section" id="privacy" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading" className="display" style={{ fontSize: 'var(--fs-h2)', marginBottom: 'var(--s5)' }}>
          Private by default
        </h2>
        <div className="trust-row">
          <div className="trust-item">
            <LockKeyhole aria-hidden="true" size={19} />
            <div>
              <strong>Your reports stay yours</strong>
              Citizens see only their own reports. There is no public incident map.
            </div>
          </div>
          <div className="trust-item">
            <EyeOff aria-hidden="true" size={19} />
            <div>
              <strong>Photos processed on your device</strong>
              Compressed in the browser, metadata removed, stored in a private bucket.
            </div>
          </div>
          <div className="trust-item">
            <Check aria-hidden="true" size={19} />
            <div>
              <strong>Nothing is automatic</strong>
              An optional AI pass can suggest a category. A person always decides.
            </div>
          </div>
        </div>
      </section>

      <section className="landing-cta">
        <div>
          <h2>Ready when you are.</h2>
        </div>
        <Link to={isSignedIn ? destination : '/signup'} className="btn btn-primary btn-lg">
          {isSignedIn ? 'Open dashboard' : 'Get started'} <ArrowRight size={19} aria-hidden="true" />
        </Link>
      </section>

      <footer className="landing-footer">
        <p className="foot-mark" aria-hidden="true">NagarWatch</p>
        <div className="foot-row">
          <span>&copy; 2026 NagarWatch</span>
          <nav aria-label="Footer">
            <Link to="/signin">Sign in</Link>
            <Link to="/signup">Create account</Link>
            <a href="#how">How it works</a>
          </nav>
          <span>Map data &copy; OpenStreetMap contributors</span>
        </div>
      </footer>
    </div>
  )
}
