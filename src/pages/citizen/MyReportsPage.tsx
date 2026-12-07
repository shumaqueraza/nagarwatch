import { Link, useSearchParams } from 'react-router-dom'
import { getMyReports } from '../../lib/api/reports'
import { useAsyncData } from '../../hooks/useAsyncData'
import { ReportRow } from '../../components/ReportRow'
import { EmptyState, Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { STATUS_LABELS } from '../../lib/status'
import { STATUS_IDS, type Paginated, type ReportListItem, type StatusId } from '../../lib/types'

const PAGE_SIZE = 5

/** My reports: a private ledger of the signed-in citizen's submissions. */
export function MyReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams()

  const statusParam = searchParams.get('status')
  const status: StatusId | null =
    statusParam && STATUS_IDS.includes(statusParam as StatusId) ? (statusParam as StatusId) : null
  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1)

  const { data, error, loading, reload } = useAsyncData<Paginated<ReportListItem>>(
    () => getMyReports(page, PAGE_SIZE, status),
    [page, status],
  )

  const changeFilter = (value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set('status', value)
    else next.delete('status')
    next.delete('page')
    setSearchParams(next, { replace: true })
  }

  const setPage = (next: number) => {
    const params = new URLSearchParams(searchParams)
    if (next > 1) params.set('page', String(next))
    else params.delete('page')
    setSearchParams(params, { replace: true })
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1
  const showingFrom = data ? (data.page - 1) * data.page_size + 1 : 0
  const showingTo = data ? Math.min(data.total, data.page * data.page_size) : 0

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">Your ledger</p>
          <h1>My reports</h1>
          <p className="lede" style={{ marginTop: 'var(--s2)' }}>
            Everything you have sent, newest first. Only you and the municipal team can read it.
          </p>
        </div>
        {data && <span className="badge tone-pending">{data.total} total</span>}
      </div>

      <div className="filter-bar">
        <div className="field" style={{ margin: 0, maxWidth: '22rem' }}>
          <label htmlFor="status-filter">Filter by status</label>
          <select
            id="status-filter"
            value={status ?? ''}
            onChange={(e) => changeFilter(e.target.value)}
          >
            <option value="">All statuses</option>
            {STATUS_IDS.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <p className="small muted" style={{ alignSelf: 'end', margin: 0 }}>
          Reports are private to your account.
        </p>
      </div>

      {loading && <Loading label="Loading your reports…" />}
      {!loading && !!error && <ErrorBanner error={error} onRetry={reload} />}

      {!loading && !error && data && data.total === 0 && (
        <EmptyState
          title={status ? 'No reports with this status' : 'You haven’t submitted any reports yet'}
          body={
            status
              ? 'Try a different status filter, or clear it to see all your reports.'
              : 'Your reports will appear here after you submit one.'
          }
          action={
            <Link to="/report/new" className="btn btn-primary">
              Report a problem
            </Link>
          }
        />
      )}

      {!loading && !error && data && data.total > 0 && (
        <>
          <p className="small muted" aria-live="polite">
            {showingFrom}–{showingTo} of {data.total} report
            {data.total === 1 ? '' : 's'}
            {status ? ` with status “${STATUS_LABELS[status]}”` : ''}
          </p>
          <div className="card-list" style={{ marginTop: 'var(--s3)' }}>
            {data.items.map((r) => (
              <ReportRow key={r.id} report={r} detailHref={`/reports/${r.id}`} />
            ))}
          </div>

          <div className="pagination">
            <span className="page-info" aria-live="polite">
              {showingFrom}–{showingTo} of {data.total}
            </span>
            <div className="inline-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPage(page - 1)}
                disabled={page <= 1}
              >
                Previous
              </button>
              <span className="small muted">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPage(page + 1)}
                disabled={page >= totalPages}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </>
  )
}