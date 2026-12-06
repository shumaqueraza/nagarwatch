import { useEffect, useState } from 'react'
import { useLocation, useParams } from 'react-router-dom'
import { Camera } from 'lucide-react'
import { getMyReportDetail, requestReview } from '../../lib/api/reports'
import { getSignedImageUrl } from '../../lib/signedUrl'
import { useAsyncData } from '../../hooks/useAsyncData'
import { MiniMap } from '../../components/MiniMap'
import { StatusBadge } from '../../components/StatusBadge'
import { EmptyState, Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { AISuggestionPanel } from '../../components/AISuggestionPanel'
import { categoryLabel } from '../../lib/categories'
import { formatDateTime } from '../../lib/dates'
import { shortId } from '../../lib/ids'
import { AppError } from '../../lib/errors'
import { useAuth } from '../../context/AuthContext'
import type { MyReportDetail } from '../../lib/types'

/** Citizen report detail: own report, public timeline, resolution evidence,
 * "Still not resolved" review request, and the optional AI panel. */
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

  // Still-not-resolved request form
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
          <CheckCircle />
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

      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--s3)', flexWrap: 'wrap' }}>
        <div>
          <h1>{categoryLabel(report.category)}</h1>
          <p className="support">
            Report {shortId(report.id)} - submitted {formatDateTime(report.created_at)}
          </p>
        </div>
        <StatusBadge status={report.status} />
      </div>

      <div className="card">
        <h2 style={{ fontSize: 'var(--h3)', marginBottom: 'var(--s3)' }}>Details</h2>
        {report.description && <p style={{ whiteSpace: 'pre-wrap' }}>{report.description}</p>}
        {!report.description && <p className="muted">No description was added.</p>}
        <dl className="meta-list" style={{ marginTop: 'var(--s3)' }}>
          {report.landmark && (
            <div className="meta-row">
              <dt>Landmark</dt>
              <dd>{report.landmark}</dd>
            </div>
          )}
          <div className="meta-row">
            <dt>Location</dt>
            <dd>
              {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
            </dd>
          </div>
          <div className="meta-row">
            <dt>Last update</dt>
            <dd>{formatDateTime(report.updated_at)}</dd>
          </div>
          {report.status === 'rejected' && report.rejection_reason && (
            <div className="meta-row">
              <dt>Rejection reason</dt>
              <dd>{report.rejection_reason}</dd>
            </div>
          )}
        </dl>
      </div>

      {report.photo_path && (
        <section className="section">
          <h2>Photo</h2>
          {photoUrl ? (
            <img className="detail-photo" src={photoUrl} alt="Photo you attached to this report" />
          ) : (
            <div className="thumb-empty" style={{ width: '100%', maxWidth: '32rem', height: 160 }}>
              <Camera aria-hidden="true" />
            </div>
          )}
        </section>
      )}

      <section className="section">
        <h2>Location</h2>
        <MiniMap
          latitude={report.latitude}
          longitude={report.longitude}
          label={`Map showing the location of report ${shortId(report.id)}`}
        />
      </section>

      {report.status === 'resolved' && report.resolution_note && (
        <section className="section">
          <h2>Resolution</h2>
          <div className="card">
            <p style={{ whiteSpace: 'pre-wrap' }}>{report.resolution_note}</p>
            {afterUrl && (
              <img
                className="detail-photo"
                style={{ marginTop: 'var(--s3)' }}
                src={afterUrl}
                alt="Resolution photo showing the cleaned state"
              />
            )}
          </div>
        </section>
      )}

      {report.status === 'resolved' && (
        <section className="section">
          <h2>Is the problem actually gone?</h2>
          {openRequests.length > 0 || reviewDone ? (
            <div role="status" className="banner banner-info">
              <div className="banner-body">
                <strong>Your review request is open.</strong>
                The municipal team has been asked to take another look. You will
                see the outcome here and on the report timeline.
              </div>
            </div>
          ) : showReviewForm ? (
            <div className="card">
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
              Still not resolved - ask for another review
            </button>
          )}
        </section>
      )}

      <section className="section">
        <h2>Updates</h2>
        {detail.updates.length === 0 ? (
          <p className="muted">No updates yet. You will see the team&apos;s progress here.</p>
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

      <section className="section">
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
      </section>
    </>
  )
}

function CheckCircle() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="10" />
      <path d="m8.5 12.5 2.5 2.5 5-5.5" />
    </svg>
  )
}
