import { Suspense, lazy } from 'react'
import { Loader2 } from 'lucide-react'

export interface MiniMapProps {
  latitude: number
  longitude: number
  label: string
  zoom?: number
}

const MiniMapCanvas = lazy(() => import('./map/MiniMapCanvas'))

/**
 * Read-only location preview. The Leaflet surface is lazy-loaded with a
 * fixed-height placeholder so nothing shifts while the chunk arrives.
 */
export function MiniMap({ latitude, longitude, label, zoom }: MiniMapProps) {
  return (
    <div className="map-wrap map-mini" role="img" aria-label={label}>
      <Suspense
        fallback={
          <div className="map-placeholder">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Loader2 size={16} className="spin" aria-hidden="true" /> Loading map
            </span>
          </div>
        }
      >
        <MiniMapCanvas latitude={latitude} longitude={longitude} label={label} zoom={zoom} />
      </Suspense>
    </div>
  )
}
