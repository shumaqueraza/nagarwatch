import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { getMyReports } from '../../lib/api/reports'
import { ReportRow } from '../../components/ReportRow'
import { EmptyState, Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { CATEGORIES } from '../../lib/categories'
import { categoryIconSvg } from '../../lib/categoryIcons'
import type { Paginated, ReportListItem } from '../../lib/types'

/** Citizen dashboard: the report action is the hero, then quick categories, then activity. */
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
          <p className="overline">Citizen dashboard</p>
          <h1>Hi{profile?.display_name ? `, ${profile.display_name}` : ''}.</h1>
          <p className="hero-copy">What needs reporting?</p>
        </div>
        <div className="dash-cta">
          <Link to="/report/new" className="btn btn-primary btn-xl">
            <Plus aria-hidden="true" /> Report a problem
          </Link>
        </div>
      </section>

      <section className="section" aria-labelledby="quick-heading">
        <div className="section-heading">
          <h2 id="quick-heading">Quick start</h2>
        </div>
        <div className="quick-rail">
          {CATEGORIES.map((c) => (
            <Link className="quick-category" to="/report/new" state={{ category: c.id }} key={c.id}>
              <span className="gallery-icon" dangerouslySetInnerHTML={{ __html: categoryIconSvg(c.id) }} />
              {c.label}
            </Link>
          ))}
        </div>
      </section>

      <section className="section" aria-labelledby="recent-heading">
        <div className="section-heading">
          <h2 id="recent-heading">Your recent reports</h2>
          {hasReports && <Link to="/reports" className="small">See all</Link>}
        </div>
        {loading && <Loading label="Loading your reports…" />}
        {!!error && <ErrorBanner error={error} onRetry={reload} />}
        {!loading && !error && data && (
          hasReports ? (
            <div>
              {(data.items ?? []).map((r) => (
                <ReportRow report={r} key={r.id} detailHref={`/reports/${r.id}`} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No reports yet"
              body="Your submitted reports and their statuses will appear here."
              action={
                <Link to="/report/new" className="btn btn-primary">
                  Report a problem
                </Link>
              }
            />
          )
        )}
      </section>
    </>
  )
}
