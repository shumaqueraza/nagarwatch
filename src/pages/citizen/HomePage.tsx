import { Link } from 'react-router-dom'
import { CheckCircle2, ClipboardList, MapPinned, Plus } from 'lucide-react'
import { getMyReports } from '../../lib/api/reports'
import { ReportRow } from '../../components/ReportRow'
import { EmptyState, Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { CATEGORIES } from '../../lib/categories'
import { categoryIconSvg } from '../../lib/categoryIcons'
import type { Paginated, ReportListItem } from '../../lib/types'
import { relativeDays } from '../../lib/dates'

/** Home: the reporting action first, a real category gallery, then the citizen's own activity. */
export function HomePage() {
  const { profile } = useAuth()
  const { data, error, loading, reload } = useAsyncData<Paginated<ReportListItem>>(
    () => getMyReports(1, 5, null),
    [],
  )

  const hasReports = (data?.total ?? 0) > 0

  return (
    <>
      <section className="home-hero">
        <p className="hero-kicker">Civic waste reporting</p>
        <h1>See a mess. <span>Report it.</span> Watch it get fixed.</h1>
        <p className="hero-copy">
          Pick a category, drop a pin, add a photo if you have one. The municipal team
          reviews it and you follow every update here.
        </p>
        <Link to="/report/new" className="btn btn-primary btn-lg">
          <Plus aria-hidden="true" /> Report a problem
        </Link>
        <p className="hero-note">No phone number. No address form. Just the problem.</p>
      </section>

      <section className="section" aria-labelledby="gallery-heading">
        <div className="section-heading">
          <div>
            <h2 id="gallery-heading">What can you report?</h2>
            <p className="support">Six things the municipal team handles. Choose the closest match.</p>
          </div>
        </div>

        <div className="category-gallery">
          {CATEGORIES.map((c, i) => (
            <article className="gallery-card" key={c.id} style={{ animationDelay: `${i * 45}ms` }}>
              <span
                className="gallery-icon"
                dangerouslySetInnerHTML={{ __html: categoryIconSvg(c.id) }}
              />
              <h3>{c.label}</h3>
              <p>{c.hint}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="steps-heading">
        <div className="section-heading">
          <div>
            <h2 id="steps-heading">How it works</h2>
            <p className="support">Three steps. No guesswork.</p>
          </div>
        </div>

        <ol className="step-list">
          <li className="step-item">
            <span className="step-icon"><ClipboardList aria-hidden="true" size={20} /></span>
            <div>
              <h3>Report</h3>
              <p>Category, location, optional photo. About a minute.</p>
            </div>
          </li>
          <li className="step-item">
            <span className="step-icon"><MapPinned aria-hidden="true" size={20} /></span>
            <div>
              <h3>Track</h3>
              <p>Your report moves through a public timeline you can see.</p>
            </div>
          </li>
          <li className="step-item">
            <span className="step-icon"><CheckCircle2 aria-hidden="true" size={20} /></span>
            <div>
              <h3>Resolved</h3>
              <p>See what was done. If it is still wrong, ask for another look.</p>
            </div>
          </li>
        </ol>
      </section>

      <section className="section" aria-labelledby="recent-heading">
        <div className="section-heading">
          <div>
            <h2 id="recent-heading">Your recent reports</h2>
            <p className="support">Only you can see these.</p>
          </div>
          {hasReports && <Link to="/reports" className="small">See all</Link>}
        </div>

        {loading && <Loading label="Loading your reports…" />}
        {!loading && !!error && <ErrorBanner error={error} onRetry={reload} />}

        {!loading && !error && !hasReports && (
          <EmptyState
            icon={<ClipboardList aria-hidden="true" />}
            title="You haven't submitted any reports yet"
            body="When you report a waste problem, it will appear here and you can follow its progress."
            action={
              <Link to="/report/new" className="btn btn-primary">
                Report a problem
              </Link>
            }
          />
        )}

        {!loading && !error && hasReports && (
          <div className="card-list" style={{ marginTop: 'var(--s4)' }}>
            {data!.items.map((r) => (
              <ReportRow key={r.id} report={r} detailHref={`/reports/${r.id}`} />
            ))}
          </div>
        )}

        {!loading && !error && data && data.total > data.items.length && (
          <p className="small muted" style={{ marginTop: 'var(--s3)' }}>
            Showing the {data.items.length} most recent of {data.total} reports
            {profile?.display_name ? `, ${profile.display_name}` : ''}.{' '}
            {data.items[0] && `Last submitted ${relativeDays(data.items[0].created_at)}.`}{' '}
            <Link to="/reports">See all your reports</Link>.
          </p>
        )}
      </section>
    </>
  )
}
