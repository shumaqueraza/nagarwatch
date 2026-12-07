import { Suspense, lazy, useState } from 'react'
import { Crosshair, Loader2, MapPin } from 'lucide-react'
import type { MapFocus } from './map/LocationMap'

const LocationMap = lazy(() => import('./map/LocationMap'))

export interface LocationPickerProps {
  latitude: number | null
  longitude: number | null
  accuracyMeters?: number | null
  onChange: (lat: number, lng: number, accuracy: number | null) => void
}

/**
 * Location selection for the report form. The map is lazy-loaded but the
 * geolocation result is never lost: it is written to controlled coordinates
 * AND to a focus request the map applies (marker, accuracy circle, flyTo).
 * Denial, timeout, unavailable GPS and insecure origins all explain
 * themselves and leave tap-to-place working.
 */
export function LocationPicker({ latitude, longitude, accuracyMeters, onChange }: LocationPickerProps) {
  const [geoStatus, setGeoStatus] = useState<string | null>(null)
  const [geoBusy, setGeoBusy] = useState(false)
  const [focus, setFocus] = useState<MapFocus | null>(null)

  const useMyLocation = () => {
    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      setGeoStatus('Your browser only shares location on a secure (https) page. Tap the map to place the pin instead.')
      return
    }
    if (!('geolocation' in navigator)) {
      setGeoStatus('Location is not available in this browser. Tap the map to place the pin instead.')
      return
    }
    setGeoBusy(true)
    setGeoStatus(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng, accuracy } = pos.coords
        setGeoBusy(false)
        // One request drives both the controlled readout and the Leaflet view.
        setFocus({ latitude: lat, longitude: lng, accuracy, nonce: Date.now() })
        onChange(lat, lng, accuracy)
        setGeoStatus(
          accuracy <= 100
            ? 'Location found. Tap or drag the pin if you want to fine-tune it.'
            : 'Location found, but it is approximate. Drag the pin or tap the map to place it exactly.',
        )
      },
      (err) => {
        setGeoBusy(false)
        if (err.code === err.PERMISSION_DENIED) {
          setGeoStatus('Location permission was denied. You can still tap the map to place the pin.')
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoStatus('Your location could not be determined. Tap the map to place the pin instead.')
        } else {
          setGeoStatus('Locating took too long. Tap the map to place the pin instead.')
        }
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    )
  }

  const readout =
    latitude != null && longitude != null
      ? `Chosen location: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
      : 'No location chosen yet.'

  return (
    <div className="location-picker">
      <div className="location-toolbar">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={useMyLocation}
          disabled={geoBusy}
          aria-describedby="geo-status"
        >
          <Crosshair aria-hidden="true" />
          {geoBusy ? 'Finding you…' : 'Use my location'}
        </button>
        <span className="small muted">
          <MapPin aria-hidden="true" size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 4 }} />
          Tap the map or drag the pin to adjust.
        </span>
      </div>
      <p id="geo-status" role="status" className={`geo-status${geoStatus ? ' visible' : ''}`}>
        {geoStatus}
      </p>
      <div className="map-wrap map-picker">
        <Suspense
          fallback={
            <div className="map-placeholder">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Loader2 size={16} className="spin" aria-hidden="true" /> Loading map
              </span>
            </div>
          }
        >
          <LocationMap
            latitude={latitude}
            longitude={longitude}
            accuracyMeters={accuracyMeters}
            focus={focus}
            onPin={onChange}
          />
        </Suspense>
      </div>
      <p className="location-readout" aria-live="polite">
        {readout}
        {accuracyMeters != null ? ` · accuracy about ${Math.round(accuracyMeters)} m` : ''}
      </p>
    </div>
  )
}
