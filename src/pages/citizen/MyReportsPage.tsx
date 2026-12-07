import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { getMyReports } from '../../lib/api/reports'
import { useAsyncData } from '../../hooks/useAsyncData'
import { ReportRow } from '../../components/ReportRow'
import { EmptyState, Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { STATUS_LABELS } from '../../lib/status'
import { STATUS_IDS, type Paginated, type ReportListItem, type StatusId } from '../../lib/types'

const PAGE_SIZE = 25

/** My reports: a private ledger of the signed-in citizen's submissions. */
export function MyReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const statusParam = searchParams.get('status')

  const status: StatusId | null =
    statusParam && STATUS_IDS.includes(statusParam as StatusId) ? (statusParam as StatusId) : null

  const { data, error, loading, reload, setData } = useAsyncData<Paginated<ReportListItem>>(
    () => getMyReports(1, PAGE_SIZE, status),
    [status],
  )

  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<unknown>(null)
  const loadMore = async () => {
    if (!data) return
    setLoadingMore(true)
    setMoreError(null)
    try {
      const next = await getMyReports(data.page + 1, PAGE_SIZE, status)
      setData((prev) => ({
        ...next,
        items: [...(prev?.items ?? []), ...next.items],
        total: next.total,
      }))
    } catch (err) {
      setMoreError(err)
    } finally {
      setLoadingMore(false)
    }
  }

  const changeFilter = (value: string) => {
    if (value) setSearchParams({ status: value })
    else setSearchParams({})
  }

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
          <select id="status-filter" value={status ?? ''} onChange={(e) => changeFilter(e.target.value)}>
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
            {data.total} report{data.total === 1 ? '' : 's'}
            {status ? ` with status “${STATUS_LABELS[status]}”` : ''}
          </p>
          <div className="card-list" style={{ marginTop: 'var(--s3)' }}>
            {data.items.map((r) => (
              <ReportRow key={r.id} report={r} detailHref={`/reports/${r.id}`} />
            ))}
          </div>
          {!!moreError && <ErrorBanner error={moreError} onRetry={() => void loadMore()} compact />}
          <div className="pagination">
            <span className="page-info" aria-live="polite">
              {data.items.length < data.total
                ? `Showing ${data.items.length} of ${data.total}`
                : `All ${data.total} report${data.total === 1 ? '' : 's'} loaded`}
            </span>
            {data.items.length < data.total && (
              <button type="button" className="btn btn-secondary" onClick={() => void loadMore()} disabled={loadingMore}>
                {loadingMore ? 'Loading…' : (
                  <>Load more <ArrowRight size={15} aria-hidden="true" /></>
                )}
              </button>
            )}
          </div>
        </>
      )}
    </>
  )
}
