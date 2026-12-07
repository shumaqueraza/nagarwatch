import { Link } from 'react-router-dom'
import { ArrowRight, Check, EyeOff, LockKeyhole, MapPin, Camera } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { CATEGORIES } from '../lib/categories'
import { categoryIconSvg } from '../lib/categoryIcons'
import { statusIconSvg } from '../lib/mapIcons'
import { STATUS_LABELS } from '../lib/status'
import { STATUS_IDS } from '../lib/types'

/** Public landing page. No incident browsing. The preview uses real statuses. */
export function LandingPage() {
  const { isSignedIn, isAdmin } = useAuth()
  const destination = isAdmin ? '/admin' : '/home'
  const trackStatuses = STATUS_IDS.filter((s) => s !== 'rejected')

  return (
    <div className="landing">
      <section className="landing-hero">
        <div>
          <p className="overline">Civic waste reporting</p>
          <h1>
            Report it. Then watch it <span>get fixed.</span>
          </h1>
          <p className="hero-copy">
            Point at the problem. The municipal team takes it from there, and
            you see every step.
          </p>
          <div className="landing-actions">
            {isSignedIn ? (
              <Link to={destination} className="btn btn-primary btn-lg">
                Open dashboard <ArrowRight size={18} aria-hidden="true" />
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
          <p className="hero-note">No phone number. About a minute.</p>
        </div>

        <div className="hero-preview" aria-label="Product preview: a report form and its status timeline">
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
              <span className="hp-field">
                <Camera />
                Photo added
              </span>
            </div>
            <div className="hp-btn">Submit report</div>
          </div>
          <div className="hp-track">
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
          <p className="hp-caption">Every status change is stamped on a public timeline.</p>
        </div>
      </section>

      <section className="landing-section" id="how" aria-labelledby="how-heading">
        <h2 id="how-heading">How it works</h2>
        <p className="landing-sub">Three steps, then the team takes over.</p>
        <div className="step-list">
          <div className="step-item">
            <span className="step-num">01</span>
            <div>
              <h3>Pick a category</h3>
              <p>Six options cover the everyday cases.</p>
            </div>
          </div>
          <div className="step-item">
            <span className="step-num">02</span>
            <div>
              <h3>Drop a pin</h3>
              <p>Tap the map, or use your location. Add a photo if it helps.</p>
            </div>
          </div>
          <div className="step-item">
            <span className="step-num">03</span>
            <div>
              <h3>Follow the fix</h3>
              <p>Assigned, in progress, resolved. You see each step land.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section" id="categories" aria-labelledby="categories-heading">
        <h2 id="categories-heading">What you can report</h2>
        <p className="landing-sub">Pick the closest match. Wrong guesses are fine.</p>
        <div className="landing-categories">
          {CATEGORIES.map((c) => (
            <div className="cat-tile" key={c.id}>
              <span className="gallery-icon" dangerouslySetInnerHTML={{ __html: categoryIconSvg(c.id) }} />
              <div>
                <h3>{c.label}</h3>
                <p>{c.hint}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="landing-section" id="privacy" aria-labelledby="privacy-heading">
        <h2 id="privacy-heading">Private by default</h2>
        <p className="landing-sub">What happens to your data.</p>
        <div className="trust-row">
          <div className="trust-item">
            <LockKeyhole aria-hidden="true" size={18} />
            <div>
              <strong>Your reports stay yours</strong>
              Citizens see only their own reports. There is no public incident map.
            </div>
          </div>
          <div className="trust-item">
            <EyeOff aria-hidden="true" size={18} />
            <div>
              <strong>Photos are processed on your device</strong>
              Compressed in the browser, stored in a private bucket, location metadata removed.
            </div>
          </div>
          <div className="trust-item">
            <Check aria-hidden="true" size={18} />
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
          <p>Submit a report and watch it move.</p>
        </div>
        <Link to={isSignedIn ? destination : '/signup'} className="btn btn-primary btn-lg">
          {isSignedIn ? 'Open dashboard' : 'Get started'} <ArrowRight size={18} aria-hidden="true" />
        </Link>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-inner">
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
