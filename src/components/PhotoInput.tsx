import { useId, useRef, useState } from 'react'
import { ImageOff, ImagePlus, RefreshCw, Trash2 } from 'lucide-react'
import { processImageFile, releasePreviewUrl, type ProcessedImage } from '../lib/image'

export interface PhotoInputProps {
  processed: ProcessedImage | null
  onChange: (processed: ProcessedImage | null) => void
  disabled?: boolean
}

/**
 * Photo selection with the full client-side pipeline: validate -> decode ->
 * resize (<= configured max edge) -> re-encode JPEG (strips EXIF/GPS) ->
 * preview before submission. Replace and remove are explicit. Processing is
 * async and yields between heavy steps so the UI stays responsive.
 */
export function PhotoInput({ processed, onChange, disabled = false }: PhotoInputProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleFiles = async (files: FileList | null) => {
    const file = files?.[0]
    if (!file) return
    setError(null)
    setBusy(true)
    try {
      const next = await processImageFile(file)
      if (processed) releasePreviewUrl(processed.previewUrl)
      onChange(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The photo could not be processed. Try a different image.')
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const remove = () => {
    if (processed) releasePreviewUrl(processed.previewUrl)
    onChange(null)
    setError(null)
  }

  return (
    <div className="field">
      <label htmlFor={inputId}>Add a photo (optional)</label>
      <p className="hint" style={{ marginTop: 0, marginBottom: 'var(--s2)' }}>
        A photo helps the team understand the problem. Images are compressed on
        your device before upload; location metadata is removed.
      </p>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={disabled || busy}
        onChange={(e) => void handleFiles(e.target.files)}
        className="visually-hidden"
      />
      {!processed ? (
        <div className="photo-box">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => inputRef.current?.click()}
            disabled={disabled || busy}
          >
            <ImagePlus aria-hidden="true" />
            {busy ? 'Preparing photo…' : 'Choose a photo'}
          </button>
        </div>
      ) : (
        <div className="photo-preview">
          <img src={processed.previewUrl} alt="Preview of the photo you chose for this report" />
          <p className="small muted">
            {processed.width}×{processed.height} pixels, {Math.round(processed.byteSize / 1024)} KB (compressed)
          </p>
          <div className="photo-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => inputRef.current?.click()} disabled={disabled || busy}>
              <RefreshCw aria-hidden="true" />
              Replace
            </button>
            <button type="button" className="btn btn-ghost-danger btn-sm" onClick={remove} disabled={disabled || busy}>
              <Trash2 aria-hidden="true" />
              Remove
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="error-text" role="alert">
          <ImageOff aria-hidden="true" size={16} style={{ alignSelf: 'center' }} />
          {error}
        </p>
      )}
    </div>
  )
}
