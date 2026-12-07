import { useState } from 'react'
import { Suspense, lazy } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Layers, Loader2 } from 'lucide-react'
import { adminGetMapReports } from '../../lib/api/admin'
import { useAsyncData } from '../../hooks/useAsyncData'
import { Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { CATEGORIES } from '../../lib/categories'
import { STATUS_LABELS } from '../../lib/status'
import { STATUS_IDS, type CategoryId, type MapReport, type SeverityId, type StatusId } from '../../lib/types'

const AdminIncidentMap = lazy(() => import('../../components/map/AdminIncidentMap'))

const STATUS_ACCENTS: Record<StatusId, string> = {
  pending: 'var(--pending)',
  assigned: 'var(--assigned)',
  in_progress: 'var(--in-progress)',
  resolved: 'var(--resolved)',
  rejected: 'var(--rejected)',
}

/**
 * The only all-reports map in v1 (administrator access only). Data comes
 * from the admin-only admin_get_map_reports RPC. Markers are coloured by
 * status with a text legend; Leaflet loads only on this route.
 */
export function AdminMapPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<StatusId | ''>('')
  const [category, setCategory] = useState<CategoryId | ''>('')
  const [severity, setSeverity] = useState<SeverityId | ''>('')

  const { data: reports, error, loading, reload } = useAsyncData<MapReport[]>(
    () =>
      adminGetMapReports(
        (status || null) as StatusId | null,
        (category || null) as CategoryId | null,
        (severity || null) as SeverityId | null,
      ),
    [status, category, severity],
  )

  return (
    <>
      <div className="page-header">
        <div>
          <p className="eyebrow">Municipal console · geography</p>
          <h1>Incident map</h1>
          <p className="lede" style={{ marginTop: 'var(--s2)' }}>
            Every located report, coloured by status. Tap a marker to open the
            review console.
          </p>
        </div>
        <span className="topbar-note">
          <Layers size={13} aria-hidden="true" /> OSM
        </span>
      </div>

      <div className="filters" aria-label="Filter map markers">
        <div className="field">
          <label htmlFor="m-status">Status</label>
          <select id="m-status" value={status} onChange={(e) => setStatus(e.target.value as StatusId | '')}>
            <option value="">All statuses</option>
            {STATUS_IDS.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="m-category">Category</label>
          <select
            id="m-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as CategoryId | '')}
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="m-severity">Priority</label>
          <select
            id="m-severity"
            value={severity}
            onChange={(e) => setSeverity(e.target.value as SeverityId | '')}
          >
            <option value="">All priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
      </div>

      <div className="map-legend" aria-label="Marker colour legend">
        {STATUS_IDS.map((s) => (
          <span key={s}>
            <i
              style={{
                background: STATUS_ACCENTS[s],
                display: 'inline-block',
                width: 12,
                height: 12,
              }}
            />
            {STATUS_LABELS[s]}
          </span>
        ))}
      </div>

      {loading && <Loading label="Loading map data…" />}
      {!loading && !!error && <ErrorBanner error={error} onRetry={reload} />}

      {!loading && !error && reports && (
        <div className="map-wrap map-full">
          <Suspense
            fallback={
              <div className="map-placeholder">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <Loader2 size={16} className="spin" aria-hidden="true" /> Loading map
                </span>
              </div>
            }
          >
            <AdminIncidentMap reports={reports} onOpenReport={(rid) => navigate(`/admin/reports/${rid}`)} />
          </Suspense>
        </div>
      )}

      {!loading && !error && reports?.length === 0 && (
        <div className="panel panel--well" style={{ marginTop: 'var(--s3)' }}>
          <p className="small" style={{ margin: 0 }}>
            No reports match these filters. Clear a filter to see more.
          </p>
        </div>
      )}

      {!loading && !error && reports && reports.length > 0 && (
        <p className="small muted" style={{ marginTop: 'var(--s3)' }}>
          Showing {reports.length} location{reports.length === 1 ? '' : 's'} (map data limited to the
          2,000 most recent reports).{' '}
          <Link to="/admin/reports">Open the full queue</Link>. Map data © OpenStreetMap contributors.
        </p>
      )}
    </>
  )
}
