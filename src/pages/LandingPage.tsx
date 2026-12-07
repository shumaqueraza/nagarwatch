import { Link } from 'react-router-dom'
import { ArrowRight, Check, Clock3, MapPin, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { CATEGORIES } from '../lib/categories'
import { categoryIconSvg } from '../lib/categoryIcons'
import { statusIconSvg } from '../lib/mapIcons'
import { STATUS_LABELS } from '../lib/status'
import { STATUS_IDS } from '../lib/types'

/**
 * Public landing page. Warm clay composition: an editorial hero paired with a
 * real interface preview, then the actual workflow and privacy model. No
 * invented testimonials, statistics or features.
 */
export function LandingPage() {
  const { isSignedIn, isAdmin } = useAuth()
  const destination = isAdmin ? '/admin' : '/home'
  const trackStatuses = STATUS_IDS.filter((s) => s !== 'rejected')

  return (
    <div className="landing">
      <section className="landing-hero" aria-labelledby="hero-title">
        <div className="hero-copy-block">
          <p className="eyebrow">Civic waste reporting</p>
          <h1 id="hero-title" className="hero-title display-xl">
            A cleaner street starts with <em>one report.</em>
          </h1>
          <p className="lede hero-lede">
            Point at the overflowing bin, the dumped mattress, the blocked drain.
            Your municipal team picks it up from there — and you watch every step
            until it is fixed.
          </p>
          <div className="hero-actions">
            {isSignedIn ? (
              <Link to={destination} className="btn btn-accent btn-xl">
                Open your workspace <ArrowRight size={20} aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link to="/signup" className="btn btn-accent btn-xl">
                  Report a problem <ArrowRight size={20} aria-hidden="true" />
                </Link>
                <Link to="/signin" className="btn btn-secondary btn-xl">
                  Sign in
                </Link>
              </>
            )}
          </div>
          <p className="hero-proof">
            <Check size={16} aria-hidden="true" />
            No phone number · About a minute · Every update visible
          </p>
        </div>

        <div className="hero-visual" aria-label="Product preview: a report and its timeline">
          <div className="hero-blob" aria-hidden="true" />
          <div className="preview-stack">
            <article className="preview-report">
              <div className="preview-report-head">
                <strong>Overflowing bin</strong>
                <span className="badge tone-pending">{STATUS_LABELS.pending}</span>
              </div>
              <div className="preview-photo" aria-hidden="true">
                <span className="preview-photo-badge">Photo added</span>
              </div>
              <div className="preview-lines" aria-hidden="true">
                <span className="preview-line w-70" />
                <span className="preview-line w-45" />
              </div>
              <div className="preview-foot">
                <span className="preview-location">
                  <MapPin size={13} aria-hidden="true" /> Near the bus stop
                </span>
                <span className="preview-pill">Submit report</span>
              </div>
            </article>
            <div className="preview-timeline" aria-label="Report timeline preview">
              {trackStatuses.slice(0, 3).map((s, i) => (
                <div className={`preview-step${i === 0 ? ' done' : ''}${i === 1 ? ' now' : ''}`} key={s}>
                  <span className="preview-dot" aria-hidden="true">
                    <span style={{ display: 'grid', width: 11, height: 11 }} dangerouslySetInnerHTML={{ __html: statusIconSvg(s) }} />
                  </span>
                  <span>{STATUS_LABELS[s]}</span>
                  {i === 0 && <small>done</small>}
                  {i === 1 && <small>now</small>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="landing-section" id="how" aria-labelledby="how-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">How it works</p>
            <h2 id="how-heading" style={{ marginTop: 'var(--s2)' }}>
              Three steps, no paperwork.
            </h2>
          </div>
          <p>
            NagarWatch is built for the moment you notice something wrong on your
            way past it. Open the app, drop a pin, move on with your day.
          </p>
        </div>
        <div className="editorial-steps">
          <div className="step">
            <span className="step-index" aria-hidden="true">1</span>
            <h3>Pick the problem</h3>
            <p>Six clear categories cover overflowing bins, dumping, burning, blocked drains and more.</p>
          </div>
          <div className="step">
            <span className="step-index" aria-hidden="true">2</span>
            <h3>Show us where</h3>
            <p>Use your location or place the pin yourself. Add a photo if it helps the crew.</p>
          </div>
          <div className="step">
            <span className="step-index" aria-hidden="true">3</span>
            <h3>Follow the fix</h3>
            <p>Every status change and note lands on your report timeline. Ask for a re-review if it is not actually fixed.</p>
          </div>
        </div>
      </section>

      <section className="landing-section" id="categories" aria-labelledby="categories-heading">
        <div className="section-head">
          <div>
            <p className="eyebrow">What you can report</p>
            <h2 id="categories-heading" style={{ marginTop: 'var(--s2)' }}>
              The everyday problems.
            </h2>
          </div>
          <p>
            One shared queue for the whole neighbourhood. Every report is private
            to you, and the municipal team sees the full picture.
          </p>
        </div>
        <div className="category-tray">
          {CATEGORIES.map((c) => (
            <span className="tray-chip" key={c.id}>
              <span className="gallery-icon" dangerouslySetInnerHTML={{ __html: categoryIconSvg(c.id) }} />
              {c.label}
            </span>
          ))}
        </div>
      </section>

      <section className="landing-section" id="privacy" aria-labelledby="privacy-heading">
        <div className="privacy-panel">
          <div>
            <p className="eyebrow" style={{ color: '#d8e3c8' }}>Private by default</p>
            <h2 id="privacy-heading" style={{ marginTop: 'var(--s2)' }}>
              Your report is not a public post.
            </h2>
            <p className="lede" style={{ marginTop: 'var(--s3)' }}>
              Citizens see only their own submissions. Photos are processed on
              your device, stored privately, and opened through short-lived
              signed links.
            </p>
          </div>
          <div className="privacy-list">
            <div className="privacy-item">
              <ShieldCheck aria-hidden="true" size={20} />
              <div>
                <strong>Visible to the right people</strong>
                <p>Row-level security keeps each report between its author and authorised municipal staff.</p>
              </div>
            </div>
            <div className="privacy-item">
              <Clock3 aria-hidden="true" size={20} />
              <div>
                <strong>Honest history</strong>
                <p>Status changes, public notes and re-review requests stay on the record.</p>
              </div>
            </div>
            <div className="privacy-item">
              <Check aria-hidden="true" size={20} />
              <div>
                <strong>No automatic decisions</strong>
                <p>An optional AI pass can suggest a category. A person always verifies, assigns and resolves.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-cta" aria-labelledby="cta-heading">
        <div className="cta-panel">
          <div>
            <h2 id="cta-heading">Something needs fixing?</h2>
            <p className="lede">Start with one report. The timeline does the rest.</p>
          </div>
          <Link to={isSignedIn ? destination : '/signup'} className="btn btn-accent btn-xl">
            {isSignedIn ? 'Open your workspace' : 'Create an account'} <ArrowRight size={20} aria-hidden="true" />
          </Link>
        </div>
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
