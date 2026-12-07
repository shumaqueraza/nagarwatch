import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { env } from '../../lib/env'
import { locationMarkerHtml } from '../../lib/mapIcons'

/** A geolocation/manual focus request. `nonce` makes repeat selections move the map again. */
export interface MapFocus {
  latitude: number
  longitude: number
  accuracy: number | null
  nonce: number
}

export interface LocationMapProps {
  latitude: number | null
  longitude: number | null
  accuracyMeters?: number | null
  focus?: MapFocus | null
  onPin: (lat: number, lng: number, accuracy: number | null) => void
}

const ACCURACY_COLOR = '#6f8a5f'

/**
 * Interactive report-form map. The map instance is created once, kept in a
 * ref, and then driven imperatively: markers, accuracy circle, viewport and
 * resize all go through Leaflet methods instead of props with side effects.
 * Tap-to-place and dragging both remain available (WCAG 2.2 2.5.7).
 */
export default function LocationMap({ latitude, longitude, accuracyMeters, focus, onPin }: LocationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const accuracyRef = useRef<L.Circle | null>(null)
  const onPinRef = useRef(onPin)
  const [ready, setReady] = useState(false)
  const appliedNonceRef = useRef<number | null>(null)

  useEffect(() => {
    onPinRef.current = onPin
  })

  /** Create or move the marker, refresh the accuracy circle, optionally move the camera. */
  const applyPin = (
    lat: number,
    lng: number,
    accuracy: number | null,
    options: { pan?: boolean; notify?: boolean } = {},
  ) => {
    const map = mapRef.current
    if (!map) return
    const { pan = false, notify = false } = options

    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng])
    } else {
      const marker = L.marker([lat, lng], {
        draggable: true,
        keyboard: true,
        alt: 'Selected report location',
        icon: L.divIcon({ html: locationMarkerHtml, className: '', iconSize: [30, 30], iconAnchor: [15, 30] }),
      }).addTo(map)
      marker.on('dragend', () => {
        const pos = marker.getLatLng()
        // A dragged pin has no trustworthy device accuracy any more.
        accuracyRef.current?.remove()
        accuracyRef.current = null
        onPinRef.current(pos.lat, pos.lng, null)
      })
      markerRef.current = marker
    }

    if (accuracy != null) {
      if (accuracyRef.current) {
        accuracyRef.current.setLatLng([lat, lng]).setRadius(Math.max(accuracy, 20))
      } else {
        accuracyRef.current = L.circle([lat, lng], {
          radius: Math.max(accuracy, 20),
          color: ACCURACY_COLOR,
          weight: 1,
          fillColor: ACCURACY_COLOR,
          fillOpacity: 0.14,
        }).addTo(map)
      }
    } else if (accuracyRef.current) {
      accuracyRef.current.remove()
      accuracyRef.current = null
    }

    if (pan) {
      map.invalidateSize({ animate: false })
      map.flyTo([lat, lng], Math.max(map.getZoom(), 16), { duration: 0.7, easeLinearity: 0.25 })
    }

    if (notify) onPinRef.current(lat, lng, accuracy)
  }

  // Create the map exactly once, then report readiness so prop sync can run.
  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current) return

    const hasPin = latitude != null && longitude != null
    const map = L.map(container, {
      center: hasPin ? [latitude!, longitude!] : env.defaultMapCenter,
      zoom: hasPin ? 16 : env.defaultMapZoom,
      attributionControl: true,
      zoomControl: true,
    })
    L.tileLayer(env.mapTileUrl, { attribution: env.mapAttribution, maxZoom: 19 }).addTo(map)

    map.on('click', (e: L.LeafletMouseEvent) => {
      applyPin(e.latlng.lat, e.latlng.lng, null, { pan: false, notify: true })
    })

    mapRef.current = map
    setReady(true)

    // The container may be sized after the Leaflet instance is created (lazy
    // chunk, dock reveal, orientation change). Keep the map honest about it.
    const resize = () => map.invalidateSize({ animate: false })
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    observer?.observe(container)
    window.addEventListener('orientationchange', resize)
    const frame = requestAnimationFrame(resize)

    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('orientationchange', resize)
      map.remove()
      mapRef.current = null
      markerRef.current = null
      accuracyRef.current = null
      setReady(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one map instance per mount
  }, [])

  // Keep the surface in sync with controlled values (geolocation, external reset).
  useEffect(() => {
    if (!ready) return
    if (latitude == null || longitude == null) return

    if (focus && focus.nonce !== appliedNonceRef.current) {
      appliedNonceRef.current = focus.nonce
      applyPin(focus.latitude, focus.longitude, focus.accuracy, { pan: true, notify: false })
      return
    }

    const pos = markerRef.current?.getLatLng()
    if (!pos || pos.lat !== latitude || pos.lng !== longitude) {
      applyPin(latitude, longitude, accuracyMeters ?? null, { pan: false, notify: false })
    }
  }, [ready, latitude, longitude, accuracyMeters, focus])

  return <div ref={containerRef} />
}
