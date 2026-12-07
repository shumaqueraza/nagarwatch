import { Link } from 'react-router-dom'
import { ArrowUpRight, Plus } from 'lucide-react'
import { getMyReports } from '../../lib/api/reports'
import { ReportRow } from '../../components/ReportRow'
import { EmptyState, Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import { CATEGORIES } from '../../lib/categories'
import { categoryIconSvg } from '../../lib/categoryIcons'
import type { Paginated, ReportListItem } from '../../lib/types'

/** Citizen dashboard: a warm greeting, one obvious action, then your activity. */
export function HomePage() {
  const { profile } = useAuth()
  const { data, error, loading, reload } = useAsyncData<Paginated<ReportListItem>>(
    () => getMyReports(1, 5, null),
    [],
  )

  const hasReports = (data?.total ?? 0) > 0

  return (
    <>
      <section className="dashboard-hero" aria-labelledby="dash-heading">
        <div className="dash-welcome">
          <p className="eyebrow">Citizen dashboard</p>
          <h1 id="dash-heading">Hi{profile?.display_name ? `, ${profile.display_name}` : ''}.</h1>
          <p className="lede">What did you notice on your way here?</p>
        </div>
        <div className="dash-cta">
          <span className="eyebrow" style={{ color: '#f6ddce' }}>One minute</span>
          <h2>Report a problem</h2>
          <p>Drop a pin, add a photo, and the municipal team takes it from there.</p>
          <Link to="/report/new" className="btn btn-xl">
            <Plus aria-hidden="true" /> Start a report
          </Link>
        </div>
      </section>

      <section className="section" aria-labelledby="quick-heading">
        <div className="section-heading">
          <div>
            <p className="section-kicker">Quick start</p>
            <h2 id="quick-heading">What needs fixing?</h2>
          </div>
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
          <div>
            <p className="section-kicker">Your activity</p>
            <h2 id="recent-heading">Recent reports</h2>
          </div>
          {hasReports && (
            <Link to="/reports" className="inline-actions" style={{ fontWeight: 700 }}>
              See all <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          )}
        </div>
        {loading && <Loading label="Loading your reports…" />}
        {!!error && <ErrorBanner error={error} onRetry={reload} />}
        {!loading && !error && data && (
          hasReports ? (
            <div className="card-list">
              {(data.items ?? []).map((r) => (
                <ReportRow report={r} key={r.id} detailHref={`/reports/${r.id}`} />
              ))}
            </div>
          ) : (
            <EmptyState
              title="No reports yet"
              body="The first thing you report will appear here with its full status timeline."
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
