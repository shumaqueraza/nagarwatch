import { Suspense, lazy, useState } from 'react'
import { Crosshair, MapPin } from 'lucide-react'
import { Loader2 } from 'lucide-react'

export interface LocationPickerProps {
  latitude: number | null
  longitude: number | null
  accuracyMeters?: number | null
  onChange: (lat: number, lng: number, accuracy: number | null) => void
}

const LocationMap = lazy(() => import('./map/LocationMap'))

/**
 * Location selection for the report form. The controls render instantly;
 * the Leaflet canvas below them is lazy-loaded with a fixed-height
 * placeholder. Geolocation runs only on an explicit button press and its
 * errors never move the pin; tap-to-place works without any permission
 * (WCAG 2.2 2.5.7 - dragging is optional).
 */
export function LocationPicker({ latitude, longitude, accuracyMeters, onChange }: LocationPickerProps) {
  const [geoStatus, setGeoStatus] = useState<string | null>(null)
  const [geoBusy, setGeoBusy] = useState(false)

  const useMyLocation = () => {
    if (!('geolocation' in navigator)) {
      setGeoStatus(
        window.isSecureContext
          ? 'Location is not available in this browser. Tap the map to place the pin instead.'
          : 'Location needs a secure (HTTPS) page. Tap the map to place the pin instead.',
      )
      return
    }
    setGeoBusy(true)
    setGeoStatus(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoBusy(false)
        // State flows down to LocationMap, which moves the marker and flies
        // the map to the detected point at street zoom.
        onChange(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy)
        setGeoStatus('Location found. Drag the pin if it needs adjusting.')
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
          <MapPin aria-hidden="true" size={14} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 4 }} />
          Tap the map to place or move the pin.
        </span>
      </div>
      {geoStatus && (
        <p role="status" className="small" style={{ color: 'var(--in-progress)', marginTop: 0 }}>
          {geoStatus}
        </p>
      )}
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
            onPin={onChange}
          />
        </Suspense>
      </div>
      <p className="location-readout" aria-live="polite">
        {readout}
        {accuracyMeters != null ? ` (accuracy about ${Math.round(accuracyMeters)} m)` : ''}
      </p>
    </div>
  )
}
