import { Link } from 'react-router-dom'
import { useAsyncData } from '../../hooks/useAsyncData'
import { adminGetOverview } from '../../lib/api/admin'
import type { AdminOverview as OverviewData } from '../../lib/types'
import { categoryLabel } from '../../lib/categories'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { shortId } from '../../lib/ids'
import { formatDate } from '../../lib/dates'

/** Compact operational overview with real, database-derived counts only. */
export function AdminOverviewPage() {
  const { data, error, loading, reload } = useAsyncData<OverviewData>(() => adminGetOverview(), [])

  if (loading) return <Loading label="Loading overview…" />
  if (error) return <ErrorBanner error={error} onRetry={reload} />
  if (!data) return null

  const counts = data.counts

  return (
    <>
      <div className="page-header">
        <h1>Overview</h1>
        <p className="support">Live counts from the reports database. Nothing here is estimated.</p>
      </div>

      <div className="stat-grid">
        <div className="stat">
          <div className="stat-num">{counts.total}</div>
          <div className="stat-label">Total reports</div>
        </div>
        <div className="stat">
          <div className="stat-num">{counts.pending}</div>
          <div className="stat-label">Pending review</div>
        </div>
        <div className="stat">
          <div className="stat-num">{counts.assigned + counts.in_progress}</div>
          <div className="stat-label">Assigned / in progress</div>
        </div>
        <div className="stat">
          <div className="stat-num">{counts.resolved}</div>
          <div className="stat-label">Resolved</div>
        </div>
      </div>

      <section className="section" aria-labelledby="awaiting">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 'var(--s3)' }}>
          <h2 id="awaiting">Awaiting review</h2>
          <Link className="small" to="/admin/reports?status=pending">
            Open the queue
          </Link>
        </div>
        {data.awaiting_review.length === 0 ? (
          <EmptyState title="No reports awaiting review" body="New reports will appear here as citizens submit them." />
        ) : (
          <div className="card-list">
            {data.awaiting_review.map((r) => (
              <article key={r.id} className="card queue-card">
                <div className="qc-top">
                  <h3 style={{ fontSize: '1.0625rem' }}>
                    <Link to={`/admin/reports/${r.id}`}>
                      {categoryLabel(r.category)} - {shortId(r.id)}
                    </Link>
                  </h3>
                  <StatusBadge status={r.status} />
                </div>
                <div className="qc-meta">
                  <span>Submitted {formatDate(r.created_at)}</span>
                  {r.landmark && <span>{r.landmark}</span>}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="prioritized">
        <h2 id="prioritized">High-priority reports</h2>
        {data.prioritized.length === 0 ? (
          <p className="muted">No reports are currently marked high priority.</p>
        ) : (
          <div className="card-list">
            {data.prioritized.map((r) => (
              <article key={r.id} className="card queue-card">
                <div className="qc-top">
                  <h3 style={{ fontSize: '1.0625rem' }}>
                    <Link to={`/admin/reports/${r.id}`}>
                      {categoryLabel(r.category)} - {shortId(r.id)}
                    </Link>
                  </h3>
                  <span className="sev sev-high">high priority</span>
                  <StatusBadge status={r.status} />
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="requests">
        <h2 id="requests">Citizen re-review requests</h2>
        {data.open_review_requests.length === 0 ? (
          <p className="muted">No open requests. Citizens can ask for a re-review after a report is resolved.</p>
        ) : (
          <div className="card-list">
            {data.open_review_requests.map((q) => (
              <article key={q.id} className="card queue-card">
                <div className="qc-top">
                  <h3 style={{ fontSize: '1.0625rem' }}>
                    <Link to={`/admin/reports/${q.report_id}`}>Report {shortId(q.report_id)}</Link>
                  </h3>
                  <StatusBadge status="resolved" />
                </div>
                {q.reason && <p className="small" style={{ marginTop: 'var(--s2)' }}>&ldquo;{q.reason}&rdquo;</p>}
                <div className="qc-meta">
                  <span>Requested {formatDate(q.created_at)}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="section" aria-labelledby="recent">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 'var(--s3)' }}>
          <h2 id="recent">Recently updated</h2>
          <Link className="small" to="/admin/map">
            View the incident map
          </Link>
        </div>
        {data.recently_updated.length === 0 ? (
          <p className="muted">No reports yet.</p>
        ) : (
          <div className="card-list">
            {data.recently_updated.map((r) => (
              <article key={r.id} className="card queue-card">
                <div className="qc-top">
                  <h3 style={{ fontSize: '1.0625rem' }}>
                    <Link to={`/admin/reports/${r.id}`}>
                      {categoryLabel(r.category)} - {shortId(r.id)}
                    </Link>
                  </h3>
                  <StatusBadge status={r.status} />
                </div>
                <div className="qc-meta">
                  <span>Last update {formatDate(r.updated_at)}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  )
}
