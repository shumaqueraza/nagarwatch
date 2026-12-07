import { useRef, useState } from 'react'
import { useAsyncData } from '../../hooks/useAsyncData'
import { Link, useSearchParams } from 'react-router-dom'
import { SearchX } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { adminListReports } from '../../lib/api/admin'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { categoryLabel } from '../../lib/categories'
import { CategoryGlyph } from '../../components/CategoryGlyph'
import { STATUS_LABELS } from '../../lib/status'
import { shortId } from '../../lib/ids'
import { formatDate } from '../../lib/dates'
import { CATEGORIES } from '../../lib/categories'
import { STATUS_IDS, type CategoryId, type Paginated, type ReportListItem, type SeverityId, type StatusId } from '../../lib/types'

const PAGE_SIZE = 5

const DATE_RANGES: Array<{ id: string; label: string; days: number | null }> = [
  { id: 'all', label: 'All time', days: null },
  { id: '24h', label: 'Last 24 hours', days: 1 },
  { id: '7d', label: 'Last 7 days', days: 7 },
  { id: '30d', label: 'Last 30 days', days: 30 },
]

/**
 * Reports queue: filterable, searchable, server-side paginated. A real table
 * on wide screens; stacked cards on phones.
 */
export function AdminReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const justDeleted = (location.state as { justDeleted?: string } | null)?.justDeleted

  const status = (searchParams.get('status') || '') as StatusId | ''
  const category = (searchParams.get('category') || '') as CategoryId | ''
  const severity = (searchParams.get('severity') || '') as SeverityId | ''
  const range = searchParams.get('range') || 'all'
  const rawSearch = searchParams.get('q') || ''

  const [searchInput, setSearchInput] = useState(rawSearch)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams)
    if (value) next.set(key, value)
    else next.delete(key)
    next.delete('page')
    setSearchParams(next, { replace: true })
  }

  const page = Math.max(1, Number.parseInt(searchParams.get('page') ?? '1', 10) || 1)

  const { data, error, loading, reload } = useAsyncData<Paginated<ReportListItem>>(async () => {
    const r = DATE_RANGES.find((x) => x.id === range)
    const dateFrom = r?.days ? new Date(Date.now() - r.days * 86_400_000).toISOString() : null
    return adminListReports({
      page,
      pageSize: PAGE_SIZE,
      status: (status || null) as StatusId | null,
      category: (category || null) as CategoryId | null,
      severity: (severity || null) as SeverityId | null,
      search: rawSearch || null,
      dateFrom,
      dateTo: null,
    })
  }, [page, status, category, severity, rawSearch, range])

  const onSearchChange = (value: string) => {
    setSearchInput(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => updateParam('q', value), 400)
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
  const hasFilters = !!(status || category || severity || rawSearch || range !== 'all')

  return (
    <>
      {justDeleted && (
        <div role="status" className="banner banner-success">
          <span className="banner-icon" aria-hidden="true">✓</span>
          <div className="banner-body">
            <strong>Report deleted.</strong> It has been removed for every account on
            every device.
          </div>
        </div>
      )}
      <div className="page-header">
        <div>
          <p className="eyebrow">Municipal console · queue</p>
          <h1>Reports</h1>
          <p className="lede" style={{ marginTop: 'var(--s2)' }}>
            Every citizen submission, filtered and paged on the server.
          </p>
        </div>
        <span className="topbar-note">Newest first</span>
      </div>

      <div className="filters" role="search" aria-label="Filter reports">
        <div className="field">
          <label htmlFor="f-status">Status</label>
          <select id="f-status" value={status} onChange={(e) => updateParam('status', e.target.value)}>
            <option value="">All statuses</option>
            {STATUS_IDS.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-category">Category</label>
          <select id="f-category" value={category} onChange={(e) => updateParam('category', e.target.value)}>
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-severity">Priority</label>
          <select id="f-severity" value={severity} onChange={(e) => updateParam('severity', e.target.value)}>
            <option value="">All priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-range">Submitted</label>
          <select id="f-range" value={range} onChange={(e) => updateParam('range', e.target.value)}>
            {DATE_RANGES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-search">Search</label>
          <input
            id="f-search"
            type="search"
            value={searchInput}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="ID, category, landmark…"
          />
        </div>
      </div>

      {loading && <Loading label="Loading reports…" />}

      {!loading && !!error && <ErrorBanner error={error} onRetry={reload} />}

      {!loading && !error && data && data.total === 0 && (
        <EmptyState
          title={hasFilters ? 'No reports match these filters' : 'No reports yet'}
          body={
            hasFilters
              ? 'Try clearing one or more filters.'
              : 'Reports will appear here as soon as citizens start submitting.'
          }
          action={
            hasFilters ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSearchParams({}, { replace: true })}
              >
                Clear filters
              </button>
            ) : undefined
          }
        />
      )}

      {!loading && !error && data && data.total > 0 && (
        <>
          <div className="queue-summary">
            <span aria-live="polite">
              <strong>
                {showingFrom}–{showingTo}
              </strong>{' '}
              of {data.total} report{data.total === 1 ? '' : 's'}
              {hasFilters ? ' · filters active' : ''}
            </span>
            {hasFilters && (
              <button
                type="button"
                className="btn btn-quiet btn-sm"
                onClick={() => {
                  setSearchInput('')
                  setSearchParams({}, { replace: true })
                }}
              >
                <SearchX size={15} aria-hidden="true" /> Clear filters
              </button>
            )}
          </div>

          {/* Desktop table */}
          <div className="table-wrap only-desktop">
            <table className="queue">
              <thead>
                <tr>
                  <th scope="col">Report</th>
                  <th scope="col">Category</th>
                  <th scope="col">Submitted</th>
                  <th scope="col">Landmark</th>
                  <th scope="col">Priority</th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="visually-hidden">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id}>
                    <td className="num">{shortId(r.id)}</td>
                    <td>{categoryLabel(r.category)}</td>
                    <td>{formatDate(r.created_at)}</td>
                    <td>{r.landmark ?? '—'}</td>
                    <td>
                      {r.severity ? (
                        <span className={`sev sev-${r.severity}`}>{r.severity}</span>
                      ) : (
                        <span className="muted">not set</span>
                      )}
                    </td>
                    <td>
                      <StatusBadge status={r.status} />
                    </td>
                    <td>
                      <Link className="btn btn-secondary btn-sm" to={`/admin/reports/${r.id}`}>
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <div className="card-list only-mobile">
            {data.items.map((r) => (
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
                  <span>Submitted {formatDate(r.created_at)}</span>
                  {r.landmark && <span>{r.landmark}</span>}
                  <span>
                    {r.severity ? (
                      <span className={`sev sev-${r.severity}`}>{r.severity}</span>
                    ) : (
                      'no priority set'
                    )}
                  </span>
                </div>
              </article>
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
