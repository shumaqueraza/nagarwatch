import { useEffect, useRef, useState } from 'react'
import { useAsyncData } from '../../hooks/useAsyncData'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Link, useNavigate } from 'react-router-dom'
import { adminGetMapReports } from '../../lib/api/admin'
import { Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { CATEGORIES, categoryLabel } from '../../lib/categories'
import { STATUS_LABELS } from '../../lib/status'
import { shortId } from '../../lib/ids'
import { env } from '../../lib/env'
import { statusIconSvg, statusMarkerHtml } from '../../lib/mapIcons'
import { STATUS_IDS, type CategoryId, type MapReport, type SeverityId, type StatusId } from '../../lib/types'

/**
 * The only all-reports map in v1 (administrator access only). Data comes
 * from the admin-only admin_get_map_reports RPC. Markers are colored by
 * status with a text legend - no clustering or density statistics.
 */
export function AdminMapPage() {
  const navigate = useNavigate()
  const [status, setStatus] = useState<StatusId | ''>('')
  const [category, setCategory] = useState<CategoryId | ''>('')
  const [severity, setSeverity] = useState<SeverityId | ''>('')
  const navigateRef = useRef(navigate)

  useEffect(() => {
    navigateRef.current = navigate
  })

  const { data: reports, error, loading, reload } = useAsyncData<MapReport[]>(
    () =>
      adminGetMapReports(
        (status || null) as StatusId | null,
        (category || null) as CategoryId | null,
        (severity || null) as SeverityId | null,
      ),
    [status, category, severity],
  )

  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current) return

    const map = L.map(container, { center: env.defaultMapCenter, zoom: env.defaultMapZoom })
    L.tileLayer(env.mapTileUrl, { attribution: env.mapAttribution, maxZoom: 19 }).addTo(map)
    layerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map

    return () => {
      map.remove()
      mapRef.current = null
      layerRef.current = null
    }
  }, [])

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    layer.clearLayers()

    for (const r of reports ?? []) {
      const icon = L.divIcon({
        className: '',
        html: statusMarkerHtml(r.status),
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      })
      const marker = L.marker([r.latitude, r.longitude], { icon, keyboard: true, alt: `Report ${shortId(r.id)} marker` })
      marker.bindPopup(
        `<strong>${categoryLabel(r.category)}</strong><br/>${shortId(r.id)} - ${STATUS_LABELS[r.status]}<br/>` +
          `<a href="/admin/reports/${r.id}" data-nw-report="${r.id}">Open report</a>`,
      )
      layer.addLayer(marker)
    }

    if ((reports?.length ?? 0) > 0) {
      const bounds = L.latLngBounds((reports ?? []).map((r) => [r.latitude, r.longitude] as [number, number]))
      mapRef.current?.fitBounds(bounds.pad(0.2), { maxZoom: 16 })
    }
  }, [reports])

  // Intercept popup links so navigation stays inside the SPA.
  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const onClick = (e: Event) => {
      const target = (e.target as HTMLElement).closest('a[data-nw-report]')
      if (target) {
        e.preventDefault()
        navigateRef.current(`/admin/reports/${target.getAttribute('data-nw-report')}`)
      }
    }
    container.addEventListener('click', onClick)
    return () => container.removeEventListener('click', onClick)
  }, [])

  return (
    <>
      <div className="page-header">
        <h1>Incident map</h1>
        <p className="support">
          Report locations from the database. Map data &copy; OpenStreetMap contributors.
        </p>
      </div>

      <div className="filters" style={{ marginBottom: 0 }}>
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
          <select id="m-category" value={category} onChange={(e) => setCategory(e.target.value as CategoryId | '')}>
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
          <select id="m-severity" value={severity} onChange={(e) => setSeverity(e.target.value as SeverityId | '')}>
            <option value="">All priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
        </div>
      </div>

      <div className="map-legend" aria-label="Marker color legend">
        {STATUS_IDS.map((s) => (
          <span key={s}>
            <span
              className={`map-marker map-marker-${s}`}
              dangerouslySetInnerHTML={{ __html: statusIconSvg(s) }}
            />
            {STATUS_LABELS[s]}
          </span>
        ))}
      </div>

      {loading && <Loading label="Loading map data…" />}
      {!loading && !!error && <ErrorBanner error={error} onRetry={reload} />}

      <div className="map-wrap map-full">
        <div ref={containerRef} />
      </div>

      {!loading && !error && reports?.length === 0 && (
        <p className="muted" style={{ marginTop: 'var(--s3)' }}>
          No reports match these filters. Clear a filter to see more.
        </p>
      )}

      {!loading && !error && reports && reports.length > 0 && (
        <p className="small muted" style={{ marginTop: 'var(--s2)' }}>
          Showing {reports.length} location{reports.length === 1 ? '' : 's'} (map data limited to the 2000 most recent reports).{' '}
          <Link to="/admin/reports">Open the full queue</Link>.
        </p>
      )}
    </>
  )
}
