import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle } from 'lucide-react'
import { CATEGORIES } from '../../lib/categories'
import { validateReportDraft, DESCRIPTION_MAX, LANDMARK_MAX } from '../../lib/validation'
import { LocationPicker } from '../../components/LocationPicker'
import { PhotoInput } from '../../components/PhotoInput'
import { ErrorBanner } from '../../components/ErrorBanner'
import {
  attachReportImage,
  clearSubmissionKey,
  createReport,
  getOrCreateSubmissionKey,
  uploadReportImage,
} from '../../lib/api/reports'
import { reportImagePath } from '../../lib/image'
import type { ProcessedImage } from '../../lib/image'
import { useAuth } from '../../context/AuthContext'
import { AppError } from '../../lib/errors'
import type { Report } from '../../lib/types'

const AI_CONSENT_FLAG = 'nagarwatch.ai_consent'

/**
 * One calm, focused, mobile-first form. Entered values are preserved on
 * recoverable failures; the submission uses one idempotency key per logical
 * submission (reused verbatim on retry), and a photo upload failure after a
 * successful report creation offers retry instead of blocking.
 */
export function NewReportPage() {
  const navigate = useNavigate()
  const { profile } = useAuth()
  const preselect = (useLocation().state as { category?: string } | null)?.category
    ?? ''

  const [category, setCategory] = useState(preselect)
  const [latitude, setLatitude] = useState<number | null>(null)
  const [longitude, setLongitude] = useState<number | null>(null)
  const [accuracy, setAccuracy] = useState<number | null>(null)
  const [landmark, setLandmark] = useState('')
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState<ProcessedImage | null>(null)
  const [aiConsent, setAiConsent] = useState(false)

  const [errors, setErrors] = useState<ReturnType<typeof validateReportDraft>>({})
  const [submitError, setSubmitError] = useState<AppError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [photoRetryState, setPhotoRetryState] = useState<{ report: Report } | null>(null)
  const [duplicateInfo, setDuplicateInfo] = useState<number | null>(null)

  // One key per logical submission, created when the citizen starts the form
  // and reused for every retry of THIS submission.
  useEffect(() => {
    getOrCreateSubmissionKey()
  }, [])

  const charCount = description.length

  const canSubmit = useMemo(
    () => !submitting,
    [submitting],
  )

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const draft = { category, latitude, longitude, description, landmark }
    const nextErrors = validateReportDraft(draft)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      const firstKey = Object.keys(nextErrors)[0]
      const anchor = document.getElementById(firstKey === 'latitude' ? 'location-section' : `field-${firstKey}`)
      // Guarded: jsdom and some older browsers do not implement scrollIntoView.
      anchor?.scrollIntoView?.({ block: 'center' })
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    let createdReport: Report | null = null
    try {
      // Idempotent creation: retries reuse the SAME client_request_id, so a
      // network retry can never create a second report row.
      const result = await createReport({
        category,
        description: description.trim() || null,
        latitude: latitude!,
        longitude: longitude!,
        landmark: landmark.trim() || null,
      })
      createdReport = result.report
      setDuplicateInfo(result.similarRecentCount)

      // The report row exists now: the idempotency key is consumed.
      clearSubmissionKey()
      if (aiConsent && photo) {
        sessionStorage.setItem(AI_CONSENT_FLAG, result.report.id)
      }

      if (photo) {
        // Photo storage/DB are separate operations: a failure here must not
        // lose the report - hand over to the dedicated recovery screen.
        await uploadAndAttach(result.report)
      }

      navigate(`/reports/${result.report.id}`, {
        state: { justSubmitted: true, similarCount: result.similarRecentCount },
        replace: true,
      })
    } catch (err) {
      if (createdReport) {
        setPhotoRetryState({ report: createdReport })
      } else {
        // Form values are preserved; the SAME idempotency key stays active so
        // a retry continues the same logical submission.
        setSubmitError(err instanceof AppError ? err : new AppError('INTERNAL', 'The report could not be submitted. Please try again.'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const uploadAndAttach = async (report: Report) => {
    if (!profile || !photo) return
    const path = reportImagePath(profile.id, report.id, 'before')
    await uploadReportImage(path, photo.blob)
    await attachReportImage({
      reportId: report.id,
      kind: 'before',
      storagePath: path,
      mimeType: 'image/jpeg',
      byteSize: photo.byteSize,
      width: photo.width,
      height: photo.height,
    })
  }

  const retryPhoto = async () => {
    if (!photoRetryState) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      await uploadAndAttach(photoRetryState.report)
      setPhotoRetryState(null)
      navigate(`/reports/${photoRetryState.report.id}`, { replace: true })
    } catch (err) {
      setSubmitError(err instanceof AppError ? err : new AppError('INTERNAL', 'The photo upload failed again. You can continue without the photo.'))
    } finally {
      setSubmitting(false)
    }
  }

  // ----- Photo recovery after successful report creation ---------------------
  if (photoRetryState) {
    return (
      <>
        <div className="page-header">
          <h1>Photo upload failed</h1>
          <p className="small muted">Your report was saved, but the photo could not be uploaded.</p>
        </div>
        {submitError && <ErrorBanner error={submitError} />}
        <div className="card">
          <p>
            The report itself is safe. You can retry the photo upload (the same
            compressed image, the same destination), or continue without it -
            the team can still review the report.
          </p>
          <div className="form-actions row">
            <button type="button" className="btn btn-primary" onClick={() => void retryPhoto()} disabled={submitting}>
              {submitting ? 'Retrying…' : 'Retry photo upload'}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                navigate(`/reports/${photoRetryState.report.id}`, { replace: true })
              }}
            >
              Continue without photo
            </button>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <div className="page-header">
        <h1>Report a problem</h1>
      </div>

      {submitError && <ErrorBanner error={submitError} />}

      <form onSubmit={submit} noValidate>
        <section className="form-section" aria-labelledby="n-cat">
          <div className="section-num"><span className="num" aria-hidden="true">01</span><h2 id="n-cat">Category</h2></div>
          <div className="field" id="field-category" aria-describedby={errors.category ? 'category-error' : undefined}>
            <label>Problem category <span aria-hidden="true">(required)</span></label>
            <div className="choice-list" role="radiogroup" aria-label="Problem category">
              {CATEGORIES.map((c) => (
                <label key={c.id} className="choice">
                  <input
                    type="radio"
                    name="category"
                    value={c.id}
                    checked={category === c.id}
                    onChange={() => setCategory(c.id)}
                  />
                  <span>
                    <span className="choice-label">{c.label}</span>
                    <br />
                    <span className="choice-hint">{c.hint}</span>
                  </span>
                </label>
              ))}
            </div>
            {errors.category && (
              <p className="error-text" id="category-error" role="alert">
                {errors.category}
              </p>
            )}
          </div>

        </section>

        <section className="form-section" id="location-section" aria-labelledby="n-loc">
          <div className="section-num"><span className="num" aria-hidden="true">02</span><h2 id="n-loc">Location</h2></div>
          <div className="field" aria-describedby={errors.latitude ? 'location-error' : undefined}>
            <span className="label">Choose the location <span aria-hidden="true">(required)</span></span>
            <LocationPicker
              latitude={latitude}
              longitude={longitude}
              accuracyMeters={accuracy}
              onChange={(lat, lng, acc) => {
                // Never silently change a chosen location: values only move
                // when the user acts (button, tap, or drag).
                setLatitude(lat)
                setLongitude(lng)
                setAccuracy(acc)
                setErrors((prev) => ({ ...prev, latitude: undefined }))
              }}
            />
            {errors.latitude && (
              <p className="error-text" id="location-error" role="alert">
                {errors.latitude}
              </p>
            )}
          </div>

        </section>

        <section className="form-section">
          <div className="section-num"><span className="num" aria-hidden="true">03</span><h2>Photo</h2></div>
          <PhotoInput processed={photo} onChange={setPhoto} disabled={submitting} />
        </section>

        <section className="form-section" aria-labelledby="n-det">
          <div className="section-num"><span className="num" aria-hidden="true">04</span><h2 id="n-det">Details</h2></div>
          <div className="field" id="field-landmark">
            <label htmlFor="landmark">Nearby landmark (optional)</label>
            <input
              id="landmark"
              type="text"
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              placeholder="e.g. opposite the bus stop"
              maxLength={LANDMARK_MAX}
              aria-describedby="landmark-count"
            />
            <p className="char-count" id="landmark-count" aria-live="polite">
              {landmark.length}/{LANDMARK_MAX}
            </p>
          </div>

          <div className="field" id="field-description" aria-describedby={errors.description ? 'description-error' : undefined}>
            <label htmlFor="description">Describe the problem (optional)</label>
            <textarea
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={DESCRIPTION_MAX + 50}
              aria-describedby="description-count"
            />
            <p className={`char-count${charCount > DESCRIPTION_MAX ? ' limit' : ''}`} id="description-count" aria-live="polite">
              {charCount}/{DESCRIPTION_MAX}
            </p>
            {errors.description && (
              <p className="error-text" id="description-error" role="alert">
                {errors.description}
              </p>
            )}
          </div>

          {photo && (
            <div className="field">
              <span className="label">AI photo analysis (optional)</span>
              <div className="consent-row">
                <input
                  id="ai-consent"
                  type="checkbox"
                  checked={aiConsent}
                  onChange={(e) => setAiConsent(e.target.checked)}
                />
                <label htmlFor="ai-consent" style={{ margin: 0 }}>
                  After submitting, I can choose to send this photo to Google
                  Gemini for an automated suggestion. On the Gemini free tier,
                  Google may use submitted content to improve its products.
                  This consent is optional and the report works fully without
                  it. Sending never happens automatically - you will confirm
                  again on the report page.
                </label>
              </div>
            </div>
          )}

          <div className="form-actions">
            <button type="submit" className="btn btn-primary btn-xl btn-block" disabled={!canSubmit}>
              {submitting ? 'Submitting…' : 'Submit report'}
            </button>
            <p className="meta" style={{ margin: 0 }}>Submitting twice is safe. It will not create a duplicate.</p>
          </div>
        </section>
      </form>

      {duplicateInfo != null && duplicateInfo > 0 && (
        <div role="status" className="banner banner-info" style={{ marginTop: 'var(--s4)' }}>
          <AlertTriangle aria-hidden="true" />
          <div className="banner-body">
            <strong>A similar problem was reported nearby in the last day.</strong>
            Your report is still useful - different residents can report the same issue.
          </div>
        </div>
      )}
    </>
  )
}
