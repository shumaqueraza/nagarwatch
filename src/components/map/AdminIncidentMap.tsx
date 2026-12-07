import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { env } from '../../lib/env'
import { statusMarkerHtml } from '../../lib/mapIcons'
import { shortId } from '../../lib/ids'
import { categoryLabel } from '../../lib/categories'
import { STATUS_LABELS } from '../../lib/status'
import type { MapReport } from '../../lib/types'

export interface AdminIncidentMapProps {
  reports: MapReport[]
  onOpenReport: (id: string) => void
}

/**
 * Administrator-only incident map. All Leaflet code lives in this
 * lazy-loaded module so the library never reaches other routes.
 */
export default function AdminIncidentMap({ reports, onOpenReport }: AdminIncidentMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layerRef = useRef<L.LayerGroup | null>(null)
  const onOpenRef = useRef(onOpenReport)

  useEffect(() => {
    onOpenRef.current = onOpenReport
  })

  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current) return

    const map = L.map(container, { center: env.defaultMapCenter, zoom: env.defaultMapZoom })
    L.tileLayer(env.mapTileUrl, { attribution: env.mapAttribution, maxZoom: 19 }).addTo(map)
    layerRef.current = L.layerGroup().addTo(map)
    mapRef.current = map

    // Route popup links through the SPA router.
    const onClick = (e: Event) => {
      const target = (e.target as HTMLElement).closest('a[data-nw-report]')
      if (target) {
        e.preventDefault()
        onOpenRef.current(target.getAttribute('data-nw-report') as string)
      }
    }
    container.addEventListener('click', onClick)

    return () => {
      container.removeEventListener('click', onClick)
      map.remove()
      mapRef.current = null
      layerRef.current = null
    }
  }, [])

  useEffect(() => {
    const layer = layerRef.current
    if (!layer) return
    layer.clearLayers()

    for (const r of reports) {
      const icon = L.divIcon({
        className: '',
        html: statusMarkerHtml(r.status),
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      })
      const marker = L.marker([r.latitude, r.longitude], {
        icon,
        keyboard: true,
        alt: `Report ${shortId(r.id)} marker`,
      })
      marker.bindPopup(
        `<strong>${categoryLabel(r.category)}</strong><br/>${shortId(r.id)} - ${STATUS_LABELS[r.status]}<br/>` +
          `<a href="/admin/reports/${r.id}" data-nw-report="${r.id}">Open report</a>`,
      )
      layer.addLayer(marker)
    }

    if (reports.length > 0) {
      const bounds = L.latLngBounds(reports.map((r) => [r.latitude, r.longitude] as [number, number]))
      mapRef.current?.fitBounds(bounds.pad(0.2), { maxZoom: 16 })
    }
  }, [reports])

  return <div ref={containerRef} />
}
