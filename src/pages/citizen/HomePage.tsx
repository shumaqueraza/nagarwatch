import { Link } from 'react-router-dom'
import { ClipboardList, Plus } from 'lucide-react'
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

/** Citizen dashboard: report first, quick categories, then the citizen's own activity. */
export function HomePage() {
  const { profile } = useAuth()
  const { data, error, loading, reload } = useAsyncData<Paginated<ReportListItem>>(
    () => getMyReports(1, 5, null),
    [],
  )

  const hasReports = (data?.total ?? 0) > 0

  return (
    <>
      <section className="dashboard-hero">
        <div>
          <p className="hero-kicker">Citizen dashboard</p>
          <h1>
            Hi{profile?.display_name ? `, ${profile.display_name}` : ''}.{' '}
            <span>Something needs reporting?</span>
          </h1>
          <p className="support">Pick a category, drop a pin, add a photo if you have one.</p>
        </div>
        <Link to="/report/new" className="btn btn-primary btn-lg">
          <Plus aria-hidden="true" /> Report a problem
        </Link>
      </section>

      <section className="section" aria-labelledby="quick-heading">
        <div className="section-heading">
          <h2 id="quick-heading">Quick start</h2>
        </div>
        <div className="quick-categories">
          {CATEGORIES.map((c) => (
            <Link className="quick-category" to="/report/new" key={c.id}>
              <span className="gallery-icon" dangerouslySetInnerHTML={{ __html: categoryIconSvg(c.id) }} />
              <span>{c.label}</span>
            </Link>
          ))}
        </div>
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
            action={<Link to="/report/new" className="btn btn-primary">Report a problem</Link>}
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
