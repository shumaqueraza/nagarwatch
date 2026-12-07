import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { env } from '../../lib/env'
import { locationMarkerHtml } from '../../lib/mapIcons'

export interface LocationMapProps {
  latitude: number | null
  longitude: number | null
  accuracyMeters?: number | null
  onPin: (lat: number, lng: number, accuracy: number | null) => void
}

const STREET_ZOOM = 16

/**
 * The interactive report-form map canvas. Heavier Leaflet code lives here so
 * the parent component can render instantly and load this surface only when
 * it is shown. Pin placement works by tap/click; dragging is optional
 * (WCAG 2.2 2.5.7).
 *
 * External coordinate changes (the "Use my location" button) move the real
 * map: a marker is created if none exists, the accuracy circle is redrawn,
 * and the view flies to street level. The container is observed so the map
 * recovers from layout changes (mounting before dimensions, orientation
 * changes, flex/grid resizes) via invalidateSize().
 */
export default function LocationMap({ latitude, longitude, accuracyMeters, onPin }: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const accuracyRef = useRef<L.Circle | null>(null)
  const onPinRef = useRef(onPin)
  useEffect(() => {
    onPinRef.current = onPin
  })

  const setPin = (lat: number, lng: number, accuracy: number | null) => {
    const map = mapRef.current
    if (!map) return
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng])
    } else {
      markerRef.current = L.marker([lat, lng], {
        draggable: true,
        keyboard: true,
        icon: L.divIcon({ html: locationMarkerHtml, className: '', iconSize: [28, 28], iconAnchor: [14, 28] }),
      }).addTo(map)
      markerRef.current.on('dragend', () => {
        const pos = markerRef.current!.getLatLng()
        onPinRef.current(pos.lat, pos.lng, null)
      })
    }
    if (accuracyRef.current) {
      accuracyRef.current.remove()
      accuracyRef.current = null
    }
    if (accuracy != null) {
      accuracyRef.current = L.circle([lat, lng], {
        radius: Math.max(accuracy, 20),
        color: '#7d9c66',
        weight: 1,
        fillOpacity: 0.15,
      }).addTo(map)
    }
    map.setView([lat, lng], Math.max(map.getZoom(), 15))
    onPinRef.current(lat, lng, accuracy)
  }

  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current) return

    const hasPin = latitude != null && longitude != null
    const map = L.map(container, {
      center: hasPin ? [latitude!, longitude!] : env.defaultMapCenter,
      zoom: hasPin ? STREET_ZOOM : env.defaultMapZoom,
      attributionControl: true,
    })
    L.tileLayer(env.mapTileUrl, { attribution: env.mapAttribution, maxZoom: 19 }).addTo(map)
    map.on('click', (e: L.LeafletMouseEvent) => {
      setPin(e.latlng.lat, e.latlng.lng, null)
    })
    mapRef.current = map

    // The container can gain its real dimensions after Leaflet initialized
    // (suspense swap, flex layout, orientation change): recompute tiles.
    const invalidate = () => map.invalidateSize()
    requestAnimationFrame(invalidate)
    const observer = new ResizeObserver(invalidate)
    observer.observe(container)

    if (hasPin) setPin(latitude!, longitude!, accuracyMeters ?? null)

    return () => {
      observer.disconnect()
      map.remove()
      mapRef.current = null
      markerRef.current = null
      accuracyRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // External coordinate changes (geolocation button, initial coordinates):
  // move the marker AND the map itself to street level. Without this, the
  // button only updated state and the map stayed where it was.
  useEffect(() => {
    const map = mapRef.current
    if (latitude == null || longitude == null || !map) return

    const marker = markerRef.current
    if (marker) {
      const current = marker.getLatLng()
      if (current.lat === latitude && current.lng === longitude) return
      marker.setLatLng([latitude, longitude])
    } else {
      markerRef.current = L.marker([latitude, longitude], {
        draggable: true,
        keyboard: true,
        icon: L.divIcon({ html: locationMarkerHtml, className: '', iconSize: [28, 28], iconAnchor: [14, 28] }),
      }).addTo(map)
      markerRef.current.on('dragend', () => {
        const pos = markerRef.current!.getLatLng()
        onPinRef.current(pos.lat, pos.lng, null)
      })
    }

    if (accuracyRef.current) {
      accuracyRef.current.remove()
      accuracyRef.current = null
    }
    if (accuracyMeters != null) {
      accuracyRef.current = L.circle([latitude, longitude], {
        radius: Math.max(accuracyMeters, 20),
        color: '#7d9c66',
        weight: 1,
        fillOpacity: 0.15,
      }).addTo(map)
    }

    map.flyTo([latitude, longitude], STREET_ZOOM, {
      duration: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.9,
    })
  }, [latitude, longitude, accuracyMeters])

  return <div ref={containerRef} />
}
