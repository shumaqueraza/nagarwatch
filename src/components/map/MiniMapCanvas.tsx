import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { env } from '../../lib/env'
import { locationMarkerHtml } from '../../lib/mapIcons'

export interface MiniMapCanvasProps {
  latitude: number
  longitude: number
  label: string
  zoom?: number
}

/** Read-only location preview for report detail pages (lazy-loaded). */
export default function MiniMapCanvas({ latitude, longitude, label, zoom = 16 }: MiniMapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current) return

    const map = L.map(container, {
      center: [latitude, longitude],
      zoom,
      scrollWheelZoom: false,
      attributionControl: true,
    })
    L.tileLayer(env.mapTileUrl, { attribution: env.mapAttribution, maxZoom: 19 }).addTo(map)
    L.marker([latitude, longitude], {
      keyboard: false,
      alt: label,
      icon: L.divIcon({ html: locationMarkerHtml, className: '', iconSize: [28, 28], iconAnchor: [14, 28] }),
    }).addTo(map)

    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latitude, longitude])

  return <div ref={containerRef} />
}
