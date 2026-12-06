import { Link } from 'react-router-dom'
import { ClipboardList } from 'lucide-react'
import { getMyReports } from '../../lib/api/reports'
import { ReportRow } from '../../components/ReportRow'
import { EmptyState, Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { useAuth } from '../../context/AuthContext'
import { useAsyncData } from '../../hooks/useAsyncData'
import type { Paginated, ReportListItem } from '../../lib/types'
import { relativeDays } from '../../lib/dates'

/** Home: make reporting the obvious first action, then the citizen's own recent activity. */
export function HomePage() {
  const { profile } = useAuth()
  const { data, error, loading, reload } = useAsyncData<Paginated<ReportListItem>>(
    () => getMyReports(1, 5, null),
    [],
  )

  const hasReports = (data?.total ?? 0) > 0

  return (
    <>
      <div className="page-header">
        <h1>Report a waste problem in your area.</h1>
        <p className="support">
          Add the location and a few details. You can follow the report here.
        </p>
      </div>

      <Link to="/report/new" className="btn btn-primary btn-lg btn-block">
        Report a problem
      </Link>

      <section className="section" aria-labelledby="recent-heading">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 'var(--s3)' }}>
          <h2 id="recent-heading">Your recent reports</h2>
          {hasReports && (
            <Link to="/reports" className="small">
              See all
            </Link>
          )}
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
