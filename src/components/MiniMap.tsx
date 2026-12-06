import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { env } from '../lib/env'
import { locationMarkerHtml } from '../lib/mapIcons'

export interface MiniMapProps {
  latitude: number
  longitude: number
  label: string
  zoom?: number
}

/**
 * Read-only location preview for report detail pages. Uses OpenStreetMap
 * tiles with visible attribution. A fixed marker, no dragging needed.
 */
export function MiniMap({ latitude, longitude, label, zoom = 16 }: MiniMapProps) {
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
    L.tileLayer(env.mapTileUrl, {
      attribution: env.mapAttribution,
      maxZoom: 19,
    }).addTo(map)
    const icon = L.divIcon({
      className: '',
      html: locationMarkerHtml,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    })
    L.marker([latitude, longitude], { icon, keyboard: false, alt: label }).addTo(map)

    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latitude, longitude])

  return (
    <div className="map-wrap map-mini" role="img" aria-label={label}>
      <div ref={containerRef} style={{ height: 220 }} />
    </div>
  )
}
