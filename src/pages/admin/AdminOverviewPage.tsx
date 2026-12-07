import { Link } from 'react-router-dom'
import { ArrowRight, ArrowUpRight, CalendarDays } from 'lucide-react'
import { useAsyncData } from '../../hooks/useAsyncData'
import { adminGetOverview } from '../../lib/api/admin'
import type { AdminOverview as OverviewData } from '../../lib/types'
import { categoryLabel } from '../../lib/categories'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { shortId } from '../../lib/ids'
import { formatDate } from '../../lib/dates'
import { CategoryGlyph } from '../../components/CategoryGlyph'

/**
 * Municipal operations desk. Real database counts lead, then the two work
 * streams that need a human decision: new reports and citizen re-reviews.
 */
export function AdminOverviewPage() {
  const { data, error, loading, reload } = useAsyncData<OverviewData>(() => adminGetOverview(), [])

  if (loading) return <Loading label="Loading overview…" />
  if (error) return <ErrorBanner error={error} onRetry={reload} />
  if (!data) return null

  const counts = data.counts
  const active = counts.assigned + counts.in_progress

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">Municipal console</p>
          <h1>Today’s desk</h1>
          <p className="lede" style={{ marginTop: 'var(--s2)' }}>
            Live counts and the reports waiting for a decision.
          </p>
        </div>
        <Link to="/admin/reports" className="btn btn-primary btn-sm">
          Open the queue <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>

      <div className="stat-strip" role="list" aria-label="Report counts">
        <div role="listitem">
          <div className="stat-num">{counts.total}</div>
          <div className="stat-label">Total reports</div>
        </div>
        <div role="listitem">
          <div className="stat-num">{counts.pending}</div>
          <div className="stat-label">Pending review</div>
        </div>
        <div role="listitem">
          <div className="stat-num">{active}</div>
          <div className="stat-label">Active</div>
        </div>
        <div role="listitem">
          <div className="stat-num">{counts.resolved}</div>
          <div className="stat-label">Resolved</div>
        </div>
      </div>

      <div className="admin-columns section">
        <div className="stack" style={{ gap: 'clamp(1.8rem, 4vw, 2.8rem)' }}>
          <section className="flow-section" aria-labelledby="awaiting">
            <div className="section-heading">
              <div>
                <p className="section-kicker">Needs triage</p>
                <h2 id="awaiting">Awaiting review</h2>
              </div>
              <Link to="/admin/reports?status=pending" className="small">
                Open the queue
              </Link>
            </div>
            {data.awaiting_review.length === 0 ? (
              <EmptyState
                title="No reports awaiting review"
                body="New reports will appear here as citizens submit them."
              />
            ) : (
              <div className="card-list">
                {data.awaiting_review.map((r) => (
                  <article key={r.id} className="queue-card">
                    <div className="qc-top">
                      <CategoryGlyph category={r.category} />
                      <h3>
                        <Link to={`/admin/reports/${r.id}`}>
                          {categoryLabel(r.category)} · {shortId(r.id)}
                        </Link>
                      </h3>
                      <StatusBadge status={r.status} />
                    </div>
                    <div className="qc-meta">
                      <span>
                        <CalendarDays size={13} aria-hidden="true" /> Submitted {formatDate(r.created_at)}
                      </span>
                      {r.landmark && <span>{r.landmark}</span>}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="flow-section" aria-labelledby="recent">
            <div className="section-heading">
              <div>
                <p className="section-kicker">Movement</p>
                <h2 id="recent">Recently updated</h2>
              </div>
              <Link to="/admin/map" className="small">
                Incident map <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </div>
            {data.recently_updated.length === 0 ? (
              <p className="muted">No reports yet.</p>
            ) : (
              <div className="card-list">
                {data.recently_updated.map((r) => (
                  <article key={r.id} className="queue-card">
                    <div className="qc-top">
                      <CategoryGlyph category={r.category} />
                      <h3>
                        <Link to={`/admin/reports/${r.id}`}>
                          {categoryLabel(r.category)} · {shortId(r.id)}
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
        </div>

        <aside className="stack" style={{ gap: 'clamp(1.8rem, 4vw, 2.8rem)' }}>
          <section className="flow-section" aria-labelledby="prioritized">
            <div className="section-heading">
              <div>
                <p className="section-kicker">Attention first</p>
                <h2 id="prioritized">High priority</h2>
              </div>
            </div>
            {data.prioritized.length === 0 ? (
              <div className="panel panel--well">
                <p className="small muted" style={{ margin: 0 }}>
                  No reports are currently marked high priority.
                </p>
              </div>
            ) : (
              <div className="card-list">
                {data.prioritized.map((r) => (
                  <article key={r.id} className="queue-card">
                    <div className="qc-top">
                      <CategoryGlyph category={r.category} />
                      <h3>
                        <Link to={`/admin/reports/${r.id}`}>
                          {categoryLabel(r.category)} · {shortId(r.id)}
                        </Link>
                      </h3>
                      <span className="sev sev-high">high priority</span>
                    </div>
                    <div className="qc-meta">
                      <span>Quality flag</span>
                      <StatusBadge status={r.status} />
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="flow-section" aria-labelledby="requests">
            <div className="section-heading">
              <div>
                <p className="section-kicker">Citizen follow-up</p>
                <h2 id="requests">Re-review requests</h2>
              </div>
            </div>
            {data.open_review_requests.length === 0 ? (
              <div className="panel panel--well">
                <p className="small muted" style={{ margin: 0 }}>
                  No open requests. Citizens can ask for a re-review after a
                  report is resolved.
                </p>
              </div>
            ) : (
              <div className="card-list">
                {data.open_review_requests.map((q) => (
                  <article key={q.id} className="queue-card">
                    <div className="qc-top">
                      <h3>
                        <Link to={`/admin/reports/${q.report_id}`}>Report {shortId(q.report_id)}</Link>
                      </h3>
                      <StatusBadge status="resolved" />
                    </div>
                    {q.reason && (
                      <p className="small" style={{ margin: 0 }}>
                        &ldquo;{q.reason}&rdquo;
                      </p>
                    )}
                    <div className="qc-meta">
                      <span>Requested {formatDate(q.created_at)}</span>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </>
  )
}
