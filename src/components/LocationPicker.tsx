import { useCallback, useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Crosshair, MapPin } from 'lucide-react'
import { env } from '../lib/env'
import { locationMarkerHtml } from '../lib/mapIcons'

export interface LocationPickerProps {
  latitude: number | null
  longitude: number | null
  accuracyMeters?: number | null
  onChange: (lat: number, lng: number, accuracy: number | null) => void
}

/**
 * Location selection for the report form:
 *  - "Use my location" uses the browser Geolocation API ONLY on an explicit
 *    user action, and its errors leave the current pin untouched.
 *  - The pin can also be placed by clicking/tapping the map (a single-pointer
 *    alternative to dragging, per WCAG 2.2 2.5.7 Dragging Movements).
 *  - Location permission is never required; the map works without it.
 */
export function LocationPicker({ latitude, longitude, accuracyMeters, onChange }: LocationPickerProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const accuracyRef = useRef<L.Circle | null>(null)
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })

  const [geoStatus, setGeoStatus] = useState<string | null>(null)
  const [geoBusy, setGeoBusy] = useState(false)

  const setPin = useCallback((lat: number, lng: number, accuracy: number | null) => {
    const map = mapRef.current
    if (!map) return
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng])
    } else {
      const icon = L.divIcon({
        className: '',
        html: locationMarkerHtml,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      })
      markerRef.current = L.marker([lat, lng], { icon, draggable: true, keyboard: true }).addTo(map)
      markerRef.current.on('dragend', () => {
        const pos = markerRef.current!.getLatLng()
        onChangeRef.current(pos.lat, pos.lng, null)
      })
    }
    if (accuracyRef.current) {
      accuracyRef.current.remove()
      accuracyRef.current = null
    }
    if (accuracy != null) {
      accuracyRef.current = L.circle([lat, lng], {
        radius: Math.max(accuracy, 20),
        color: 'var(--green-800)',
        weight: 1,
        fillOpacity: 0.12,
      }).addTo(map)
    }
    map.setView([lat, lng], Math.max(map.getZoom(), 15))
    onChangeRef.current(lat, lng, accuracy)
  }, [])

  useEffect(() => {
    const container = containerRef.current
    if (!container || mapRef.current) return

    const hasPin = latitude != null && longitude != null
    const map = L.map(container, {
      center: hasPin ? [latitude!, longitude!] : env.defaultMapCenter,
      zoom: hasPin ? 16 : env.defaultMapZoom,
      attributionControl: true,
    })
    L.tileLayer(env.mapTileUrl, { attribution: env.mapAttribution, maxZoom: 19 }).addTo(map)
    map.on('click', (e: L.LeafletMouseEvent) => {
      setPin(e.latlng.lat, e.latlng.lng, null)
    })
    mapRef.current = map

    if (hasPin) setPin(latitude!, longitude!, accuracyMeters ?? null)

    return () => {
      map.remove()
      mapRef.current = null
      markerRef.current = null
      accuracyRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setGeoStatus('Location is not available in this browser. Tap the map to place the pin instead.')
      return
    }
    setGeoBusy(true)
    setGeoStatus(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false)
        setGeoStatus(null)
        setPin(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy)
      },
      (err) => {
        setGeoBusy(false)
        if (err.code === err.PERMISSION_DENIED) {
          setGeoStatus('Location permission was denied. Tap the map to place the pin instead.')
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoStatus('Your location could not be determined right now. Tap the map to place the pin instead.')
        } else {
          setGeoStatus('Locating took too long. Tap the map to place the pin instead.')
        }
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 60_000 },
    )
  }

  const readout =
    latitude != null && longitude != null
      ? `Chosen location: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
      : 'No location chosen yet.'

  return (
    <div>
      <div className="inline-actions" style={{ marginBottom: 'var(--s3)' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={useMyLocation} disabled={geoBusy}>
          <Crosshair aria-hidden="true" />
          {geoBusy ? 'Locating…' : 'Use my location'}
        </button>
        <span className="small muted">
          <MapPin aria-hidden="true" style={{ display: 'inline', verticalAlign: '-3px', marginRight: 4 }} size={14} />
          Tap the map to place or move the pin.
        </span>
      </div>
      {geoStatus && (
        <p role="status" className="small" style={{ color: 'var(--amber-700)', marginTop: 0 }}>
          {geoStatus}
        </p>
      )}
      <div className="map-wrap map-picker">
        <div ref={containerRef} style={{ height: 300 }} />
      </div>
      <p className="location-readout" aria-live="polite">
        {readout}
        {accuracyMeters != null ? ` (accuracy about ${Math.round(accuracyMeters)} m)` : ''}
      </p>
    </div>
  )
}
