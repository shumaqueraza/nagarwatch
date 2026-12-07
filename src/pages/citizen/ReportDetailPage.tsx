import { useEffect, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { Camera, MapPin, RotateCcw } from 'lucide-react'
import { getMyReportDetail, requestReview } from '../../lib/api/reports'
import { getSignedImageUrl } from '../../lib/signedUrl'
import { useAsyncData } from '../../hooks/useAsyncData'
import { MiniMap } from '../../components/MiniMap'
import { STATUS_LABELS } from '../../lib/status'
import { EmptyState, Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { AISuggestionPanel } from '../../components/AISuggestionPanel'
import { categoryLabel } from '../../lib/categories'
import { formatDateTime } from '../../lib/dates'
import { shortId } from '../../lib/ids'
import { AppError } from '../../lib/errors'
import { useAuth } from '../../context/AuthContext'
import type { MyReportDetail, StatusId } from '../../lib/types'

const PROGRESS: StatusId[] = ['pending', 'assigned', 'in_progress', 'resolved']

function ProgressRail({ status }: { status: StatusId }) {
  if (status === 'rejected') return null
  const current = PROGRESS.indexOf(status)
  return (
    <ol className="progress-rail" aria-label="Report progress">
      {PROGRESS.map((s, i) => (
        <li
          key={s}
          className={i < current ? 'is-done' : i === current ? 'is-current' : ''}
          aria-current={i === current ? 'step' : undefined}
        >
          <span className="progress-dot" aria-hidden="true" />
          <span>{STATUS_LABELS[s]}</span>
        </li>
      ))}
    </ol>
  )
}

/** Citizen report detail: evidence, location, resolution, review request and timeline. */
export function ReportDetailPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const { profile } = useAuth()
  const { data: detail, error, loading, reload } = useAsyncData<MyReportDetail>(
    () => getMyReportDetail(id),
    [id],
  )

  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [afterUrl, setAfterUrl] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    const apply = async () => {
      const before = detail?.report.photo_path
        ? await getSignedImageUrl(detail.report.photo_path)
        : null
      const after = detail?.report.resolution_photo_path
        ? await getSignedImageUrl(detail.report.resolution_photo_path)
        : null
      if (active) {
        setPhotoUrl(before)
        setAfterUrl(after)
      }
    }
    void apply()
    return () => {
      active = false
    }
  }, [detail?.report.photo_path, detail?.report.resolution_photo_path, detail])

  const [showReviewForm, setShowReviewForm] = useState(false)
  const [reason, setReason] = useState('')
  const [reviewBusy, setReviewBusy] = useState(false)
  const [reviewError, setReviewError] = useState<AppError | null>(null)
  const [reviewDone, setReviewDone] = useState(false)

  const justSubmitted = (location.state as { justSubmitted?: boolean } | null)?.justSubmitted ?? false
  const similarCount = (location.state as { similarCount?: number | null } | null)?.similarCount ?? null

  const openRequests = detail?.review_requests.filter((q) => q.status === 'open') ?? []
  const report = detail?.report

  const submitReview = async () => {
    if (!report) return
    setReviewBusy(true)
    setReviewError(null)
    try {
      await requestReview(report.id, reason.trim() || null)
      setReviewDone(true)
      setShowReviewForm(false)
      await reload()
    } catch (err) {
      setReviewError(err instanceof AppError ? err : new AppError('INTERNAL', 'The request could not be sent. Please try again.'))
    } finally {
      setReviewBusy(false)
    }
  }

  if (loading) return <Loading label="Loading report…" />

  if (error) {
    const notFound = error instanceof AppError && (error.code === 'NOT_FOUND' || error.code === 'FORBIDDEN')
    return notFound ? (
      <EmptyState
        title="We could not find that report"
        body="It may not exist, or it may belong to another account. Reports are private to the person who submitted them."
        action={
          <a href="/reports" className="btn btn-secondary">
            Back to my reports
          </a>
        }
      />
    ) : (
      <ErrorBanner error={error} onRetry={reload} />
    )
  }

  if (!report || !detail) return null

  return (
    <>
      {justSubmitted && (
        <div role="status" className="banner banner-success">
          <span className="banner-icon" aria-hidden="true">✓</span>
          <div className="banner-body">
            <strong>Report submitted.</strong>
            Your reference is {shortId(report.id)}. The municipal team will review it.
          </div>
        </div>
      )}
      {similarCount != null && similarCount > 0 && !justSubmitted && (
        <div role="status" className="banner banner-info">
          <div className="banner-body">
            A similar problem was reported nearby in the last day. Your report is still useful.
          </div>
        </div>
      )}

      <div className="status-hero">
        <div>
          <p className="overline">Report {shortId(report.id)}</p>
          <h1>{categoryLabel(report.category)}</h1>
          <p className="meta">
            Submitted {formatDateTime(report.created_at)} · last update {formatDateTime(report.updated_at)}
          </p>
          <ProgressRail status={report.status} />
        </div>
      </div>

      <div className="detail-grid">
        <div className="detail-main">
          <section className="panel" aria-labelledby="details-heading">
            <h2 id="details-heading" style={{ fontSize: 'var(--fs-h3)' }}>Details</h2>
            <div style={{ marginTop: 'var(--s3)' }}>
              {report.description ? (
                <p style={{ whiteSpace: 'pre-wrap' }}>{report.description}</p>
              ) : (
                <p className="muted">No description was added.</p>
              )}
            </div>
            <dl className="meta-list" style={{ marginTop: 'var(--s4)' }}>
              {report.landmark && (
                <div className="meta-row">
                  <dt>Landmark</dt>
                  <dd>{report.landmark}</dd>
                </div>
              )}
              <div className="meta-row">
                <dt>Location</dt>
                <dd>{report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}</dd>
              </div>
              {report.status === 'rejected' && report.rejection_reason && (
                <div className="meta-row">
                  <dt>Rejection reason</dt>
                  <dd>{report.rejection_reason}</dd>
                </div>
              )}
            </dl>
          </section>

          {report.photo_path && (
            <section className="section" aria-labelledby="photo-heading">
              <div className="section-heading">
                <h2 id="photo-heading" style={{ fontSize: 'var(--fs-h3)' }}>
                  <Camera aria-hidden="true" size={18} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                  Photo
                </h2>
              </div>
              {photoUrl ? (
                <img
                  className="detail-photo"
                  src={photoUrl}
                  alt="Photo you attached to this report"
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <div className="empty-state" style={{ display: 'grid', placeItems: 'center', height: 160 }}>
                  <Camera aria-hidden="true" />
                  <span className="small muted">The photo is being prepared.</span>
                </div>
              )}
            </section>
          )}

          <section className="section" aria-labelledby="map-heading">
            <div className="section-heading">
              <h2 id="map-heading" style={{ fontSize: 'var(--fs-h3)' }}>
                <MapPin aria-hidden="true" size={18} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                Location
              </h2>
            </div>
            <MiniMap
              latitude={report.latitude}
              longitude={report.longitude}
              label={`Map showing the location of report ${shortId(report.id)}`}
            />
          </section>

          {report.status === 'resolved' && (report.resolution_note || afterUrl) && (
            <section className="section" aria-labelledby="resolution-heading">
              <div className="section-heading">
                <h2 id="resolution-heading" style={{ fontSize: 'var(--fs-h3)' }}>Resolution</h2>
              </div>
              <div className="panel panel--sage">
                {report.resolution_note && <p style={{ whiteSpace: 'pre-wrap' }}>{report.resolution_note}</p>}
                {afterUrl && (
                  <img
                    className="detail-photo"
                    style={{ marginTop: 'var(--s3)' }}
                    src={afterUrl}
                    alt="Resolution photo showing the cleaned state"
                    loading="lazy"
                    decoding="async"
                  />
                )}
              </div>
            </section>
          )}

          {report.status === 'resolved' && (
            <section className="section" aria-labelledby="review-heading">
              <div className="section-heading">
                <h2 id="review-heading" style={{ fontSize: 'var(--fs-h3)' }}>Is the problem actually gone?</h2>
              </div>
              {openRequests.length > 0 || reviewDone ? (
                <div role="status" className="banner banner-info" style={{ marginBottom: 0 }}>
                  <div className="banner-body">
                    <strong>Your review request is open.</strong>
                    The municipal team has been asked to take another look. You will
                    see the outcome here and on the report timeline.
                  </div>
                </div>
              ) : showReviewForm ? (
                <div className="panel">
                  <div className="field">
                    <label htmlFor="review-reason">What is still wrong? (optional)</label>
                    <textarea
                      id="review-reason"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      maxLength={500}
                    />
                    <p className="char-count">{reason.length}/500</p>
                  </div>
                  {reviewError && <ErrorBanner error={reviewError} compact />}
                  <div className="form-actions row">
                    <button type="button" className="btn btn-primary" onClick={() => void submitReview()} disabled={reviewBusy}>
                      {reviewBusy ? 'Sending…' : 'Send review request'}
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => setShowReviewForm(false)} disabled={reviewBusy}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" className="btn btn-secondary" onClick={() => setShowReviewForm(true)}>
                  <RotateCcw aria-hidden="true" /> Still not resolved — ask for another review
                </button>
              )}
            </section>
          )}
        </div>

        <aside className="detail-aside">
          <section className="panel" aria-labelledby="updates-heading">
            <div className="section-heading" style={{ marginBottom: 'var(--s3)' }}>
              <h2 id="updates-heading" style={{ fontSize: 'var(--fs-h3)' }}>Updates</h2>
            </div>
            {detail.updates.length === 0 ? (
              <p className="muted small">No updates yet. You will see the team&apos;s progress here.</p>
            ) : (
              <ul className="timeline">
                {[...detail.updates].reverse().map((u) => (
                  <li key={u.id}>
                    <span className="tl-date">{formatDateTime(u.created_at)}</span>
                    <p className="tl-msg">{u.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <AISuggestionPanel
            reportId={report.id}
            canRequest={report.reporter_id === profile?.id}
            photoPresent={!!report.photo_path}
            job={detail.ai_job}
            storedSuggestion={
              report.ai_processed_at
                ? {
                    is_waste_related: undefined,
                    category: report.ai_category ?? undefined,
                    severity: report.ai_severity ?? undefined,
                    description: report.ai_description ?? undefined,
                  }
                : null
            }
            onUpdated={reload}
          />
        </aside>
      </div>
    </>
  )
}
