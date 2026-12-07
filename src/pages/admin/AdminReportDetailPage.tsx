import { useEffect, useState, type ReactNode } from 'react'
import { useAsyncData } from '../../hooks/useAsyncData'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Camera,
  ClipboardCheck,
  History,
  ImagePlus,
  MapPin,
  MessageSquare,
  NotebookPen,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { adminDeleteReport, adminGetReport, adminReviewRequest, adminTeamSuggestions, adminUpdateReport } from '../../lib/api/admin'
import { attachReportImage, uploadReportImage } from '../../lib/api/reports'
import { getSignedImageUrl } from '../../lib/signedUrl'
import { processImageFile, reportImagePath, releasePreviewUrl, type ProcessedImage } from '../../lib/image'
import { MiniMap } from '../../components/MiniMap'
import { StatusBadge } from '../../components/StatusBadge'
import { Loading } from '../../components/EmptyState'
import { ErrorBanner } from '../../components/ErrorBanner'
import { AISuggestionPanel } from '../../components/AISuggestionPanel'
import { categoryLabel, CATEGORIES } from '../../lib/categories'
import { ALLOWED_TRANSITIONS, statusLabel } from '../../lib/status'
import { formatDateTime } from '../../lib/dates'
import { shortId } from '../../lib/ids'
import { AppError } from '../../lib/errors'
import type { AdminReportDetail, CategoryId, ReportUpdate, SeverityId, StatusId } from '../../lib/types'

const STATUS_ACTION_LABELS: Partial<Record<StatusId, string>> = {
  assigned: 'Assign and set status',
  in_progress: 'Move to In progress',
  resolved: 'Mark resolved',
  rejected: 'Reject report',
  pending: 'Return to Pending review',
}

/**
 * Admin review console. All mutations are version-checked server-side:
 * if another admin changed the report first, a conflict banner offers a
 * reload - the latest data is never silently overwritten.
 */
export function AdminReportDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()

  const {
    data: detail,
    error,
    loading,
    reload,
    setData,
  } = useAsyncData<AdminReportDetail>(() => adminGetReport(id), [id])
  const [conflict, setConflict] = useState(false)

  const [photoUrl, setPhotoUrl] = useState<string | null>(null)
  const [afterUrl, setAfterUrl] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    const apply = async () => {
      const before = detail?.report.photo_path ? await getSignedImageUrl(detail.report.photo_path) : null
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

  // --- details form state
  const [category, setCategory] = useState<CategoryId | ''>('')
  const [severity, setSeverity] = useState<SeverityId | ''>('')
  const [team, setTeam] = useState('')
  const [teamSuggestions, setTeamSuggestions] = useState<string[]>([])
  useEffect(() => {
    const sync = async () => {
      if (!detail) return
      setCategory(detail.report.category)
      setSeverity(detail.report.severity ?? '')
      setTeam(detail.report.assigned_team ?? '')
      const teams = await adminTeamSuggestions().catch(() => [] as string[])
      setTeamSuggestions(teams)
    }
    void sync()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sync when a different report is opened
  }, [detail?.report.id])

  // --- status transition state
  const [targetStatus, setTargetStatus] = useState<StatusId | ''>('')
  const [transitionMessage, setTransitionMessage] = useState('')
  const [rejectionReason, setRejectionReason] = useState('')
  const [resolutionNote, setResolutionNote] = useState('')
  const [resolutionPhoto, setResolutionPhoto] = useState<ProcessedImage | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [confirmReject, setConfirmReject] = useState(false)

  // --- notes state
  const [publicMessage, setPublicMessage] = useState('')
  const [internalNote, setInternalNote] = useState('')

  // --- per-section busy/error
  const [detailsBusy, setDetailsBusy] = useState(false)
  const [detailsError, setDetailsError] = useState<unknown>(null)
  const [statusBusy, setStatusBusy] = useState(false)
  const [statusError, setStatusError] = useState<unknown>(null)
  const [notesBusy, setNotesBusy] = useState(false)
  const [notesError, setNotesError] = useState<unknown>(null)
  const [requestError, setRequestError] = useState<unknown>(null)

  // --- deletion state
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [deleteError, setDeleteError] = useState<unknown>(null)

  if (loading) return <Loading label="Loading report…" />
  if (error) return <ErrorBanner error={error} onRetry={reload} />
  if (!detail) return null

  const report = detail.report
  const version = report.version

  const guardConflict = (err: unknown): boolean => {
    if (err instanceof AppError && err.isVersionConflict) {
      setConflict(true)
      return true
    }
    return false
  }

  const afterMutation = (newReport: { version: number; status: StatusId }) => {
    setData((prev) =>
      prev
        ? {
            ...prev,
            report: { ...prev.report, version: newReport.version, status: newReport.status },
          }
        : prev,
    )
    void reload()
  }

  const saveDetails = async () => {
    setDetailsBusy(true)
    setDetailsError(null)
    try {
      const updated = await adminUpdateReport({
        reportId: report.id,
        expectedVersion: version,
        category: (category || null) as CategoryId | null,
        severity: (severity || null) as SeverityId | null,
        assignedTeam: team.trim() || null,
      })
      afterMutation(updated)
    } catch (err) {
      if (!guardConflict(err)) setDetailsError(err)
    } finally {
      setDetailsBusy(false)
    }
  }

  const pickResolutionPhoto = async (file: File | null | undefined) => {
    if (!file) return
    setPhotoBusy(true)
    try {
      const processed = await processImageFile(file)
      if (resolutionPhoto) releasePreviewUrl(resolutionPhoto.previewUrl)
      setResolutionPhoto(processed)
    } catch (err) {
      setStatusError(err instanceof Error ? err : new Error('The photo could not be processed.'))
    } finally {
      setPhotoBusy(false)
    }
  }

  const performStatusChange = async () => {
    if (!targetStatus) return
    setStatusBusy(true)
    setStatusError(null)
    try {
      let resolutionPath: string | null = null
      if (targetStatus === 'resolved' && resolutionPhoto) {
        // Storage first, then the DB mutation that references it.
        const path = reportImagePath(report.reporter_id, report.id, 'after')
        await uploadReportImage(path, resolutionPhoto.blob)
        await attachReportImage({
          reportId: report.id,
          kind: 'after',
          storagePath: path,
          mimeType: 'image/jpeg',
          byteSize: resolutionPhoto.byteSize,
          width: resolutionPhoto.width,
          height: resolutionPhoto.height,
        })
        resolutionPath = path
      }

      const updated = await adminUpdateReport({
        reportId: report.id,
        // The after-photo attach bumped the version by 1 before this call.
        expectedVersion: resolutionPath ? version + 1 : version,
        newStatus: targetStatus,
        assignedTeam: targetStatus === 'assigned' ? team.trim() || null : null,
        rejectionReason: targetStatus === 'rejected' ? rejectionReason.trim() : null,
        resolutionNote: targetStatus === 'resolved' ? resolutionNote.trim() : null,
        message: transitionMessage.trim() || null,
      })
      afterMutation(updated)
      setTargetStatus('')
      setTransitionMessage('')
      setRejectionReason('')
      setResolutionNote('')
      if (resolutionPhoto) releasePreviewUrl(resolutionPhoto.previewUrl)
      setResolutionPhoto(null)
    } catch (err) {
      if (!guardConflict(err)) setStatusError(err)
    } finally {
      setStatusBusy(false)
    }
  }

  const saveNotes = async () => {
    setNotesBusy(true)
    setNotesError(null)
    try {
      await adminUpdateReport({
        reportId: report.id,
        expectedVersion: version,
        message: publicMessage.trim() || null,
        internalNote: internalNote.trim() || null,
      })
      setPublicMessage('')
      setInternalNote('')
      void reload()
    } catch (err) {
      if (!guardConflict(err)) setNotesError(err)
    } finally {
      setNotesBusy(false)
    }
  }

  const handleReviewRequest = async (
    requestId: string,
    decision: 'reviewed' | 'dismissed' | 'reopen',
  ) => {
    let message: string | null = null
    if (decision === 'reopen') {
      message = window.prompt('Add a short justification for reopening this report (shown on the public timeline):')
      if (!message || !message.trim()) return
    }
    try {
      await adminReviewRequest(requestId, decision, message)
      void reload()
    } catch (err) {
      if (!guardConflict(err)) setRequestError(err)
    }
  }

  const deleteReport = async () => {
    setDeleteBusy(true)
    setDeleteError(null)
    try {
      await adminDeleteReport(report.id)
      navigate('/admin/reports?deleted=1', { replace: true, state: { justDeleted: report.id } })
    } catch (err) {
      setDeleteError(err)
    } finally {
      setDeleteBusy(false)
    }
  }

  const allowedNext = ALLOWED_TRANSITIONS[report.status].filter((s) => s !== report.status)
  const needsTeamField = targetStatus === 'assigned' && !team.trim()
  const needsResolutionNote = targetStatus === 'resolved' && !resolutionNote.trim()
  const needsRejectionReason = targetStatus === 'rejected' && !rejectionReason.trim()
  const needsReopenJustification =
    report.status === 'resolved' && targetStatus === 'in_progress' && !transitionMessage.trim()
  const transitionReady =
    !!targetStatus && !needsTeamField && !needsResolutionNote && !needsRejectionReason && !needsReopenJustification

  const panelTitle = (icon: ReactNode, text: string) => (
    <h2 className="workbench-title">
      {icon}
      {text}
    </h2>
  )

  return (
    <>
      <p className="small" style={{ marginBottom: 'var(--s3)' }}>
        <Link to="/admin/reports" className="cluster" style={{ display: 'inline-flex', gap: 6, fontWeight: 700 }}>
          <ArrowLeft size={15} aria-hidden="true" /> Back to the queue
        </Link>
      </p>

      {conflict && (
        <div role="alert" className="banner banner-error">
          <div className="banner-body">
            <strong>This report changed while you were editing.</strong>
            Another administrator saved an update first. Nothing you entered was
            applied. Reload to review the latest version before deciding.
            <div className="banner-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={reload}>
                Reload latest version
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => navigate('/admin/reports')}
              >
                Back to the queue
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="status-hero">
        <div>
          <p className="overline">Report {shortId(report.id)} · version {version}</p>
          <h1>{categoryLabel(report.category)}</h1>
          <p className="meta">
            Submitted by {report.reporter_display_name ?? 'a citizen'} on {formatDateTime(report.created_at)}
          </p>
        </div>
        <StatusBadge status={report.status} />
      </div>

      <div className="detail-grid admin">
        <div className="stack" style={{ gap: 'clamp(1.2rem, 3vw, 2rem)' }}>
          <section className="panel" aria-labelledby="submitted-heading">
            <h2
              id="submitted-heading"
              style={{ fontSize: 'var(--fs-h3)', fontFamily: 'var(--font)', fontWeight: 800 }}
            >
              Submitted details
            </h2>
            <div style={{ marginTop: 'var(--s3)' }}>
              {report.description ? (
                <p style={{ whiteSpace: 'pre-wrap' }}>{report.description}</p>
              ) : (
                <p className="muted">No description provided.</p>
              )}
            </div>
            <dl className="meta-list" style={{ marginTop: 'var(--s3)' }}>
              {report.landmark && (
                <div className="meta-row">
                  <dt>Landmark</dt>
                  <dd>{report.landmark}</dd>
                </div>
              )}
              <div className="meta-row">
                <dt>Coordinates</dt>
                <dd>
                  {report.latitude.toFixed(5)}, {report.longitude.toFixed(5)}
                </dd>
              </div>
              {report.assigned_team && (
                <div className="meta-row">
                  <dt>Assigned team</dt>
                  <dd>{report.assigned_team}</dd>
                </div>
              )}
              {report.status === 'rejected' && report.rejection_reason && (
                <div className="meta-row">
                  <dt>Rejection reason</dt>
                  <dd>{report.rejection_reason}</dd>
                </div>
              )}
            </dl>
          </section>

          {report.photo_path && (
            <section className="panel" aria-labelledby="evidence-heading">
              <h2
                id="evidence-heading"
                style={{ fontSize: 'var(--fs-h3)', fontFamily: 'var(--font)', fontWeight: 800 }}
              >
                <Camera aria-hidden="true" size={18} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                Photo evidence
              </h2>
              {photoUrl && (
                <img
                  className="detail-photo"
                  style={{ marginTop: 'var(--s3)' }}
                  src={photoUrl}
                  alt="Photo submitted with this report"
                  loading="lazy"
                  decoding="async"
                />
              )}
            </section>
          )}

          <section className="panel" aria-labelledby="location-heading">
            <h2
              id="location-heading"
              style={{ fontSize: 'var(--fs-h3)', fontFamily: 'var(--font)', fontWeight: 800 }}
            >
              <MapPin aria-hidden="true" size={18} style={{ verticalAlign: '-3px', marginRight: 6 }} />
              Location
            </h2>
            <div style={{ marginTop: 'var(--s3)' }}>
              <MiniMap
                latitude={report.latitude}
                longitude={report.longitude}
                label={`Map showing the location of report ${shortId(report.id)}`}
              />
            </div>
          </section>

          {report.status === 'resolved' && (report.resolution_note || afterUrl) && (
            <section className="panel panel--sage" aria-labelledby="resolution-heading">
              <h2
                id="resolution-heading"
                style={{ fontSize: 'var(--fs-h3)', fontFamily: 'var(--font)', fontWeight: 800 }}
              >
                Resolution record
              </h2>
              <div style={{ marginTop: 'var(--s3)' }}>
                {report.resolution_note && <p>{report.resolution_note}</p>}
                {afterUrl && (
                  <img
                    className="detail-photo"
                    style={{ marginTop: 'var(--s3)' }}
                    src={afterUrl}
                    alt="Resolution photo"
                    loading="lazy"
                    decoding="async"
                  />
                )}
              </div>
            </section>
          )}

          <section className="panel" aria-labelledby="timeline-heading">
            <h2
              id="timeline-heading"
              style={{ fontSize: 'var(--fs-h3)', fontFamily: 'var(--font)', fontWeight: 800 }}
            >
              <History aria-hidden="true" size={18} style={{ verticalAlign: '-3px', marginRight: 6 }} />
              Full timeline
            </h2>
            <p className="hint" style={{ marginTop: 'var(--s1)' }}>
              Includes internal notes that citizens never see.
            </p>
            <ul className="timeline" style={{ marginTop: 'var(--s4)' }}>
              {[...detail.updates].reverse().map((u: ReportUpdate) => (
                <li
                  key={u.id}
                  style={u.visibility === 'internal' ? { borderLeftColor: 'var(--amber-700)' } : undefined}
                >
                  <span className="tl-date">
                    {formatDateTime(u.created_at)} ·{' '}
                    {u.visibility === 'internal' ? 'internal note' : 'public update'}
                    {u.from_status && u.to_status
                      ? ` (${statusLabel(u.from_status)} → ${statusLabel(u.to_status)})`
                      : ''}
                  </span>
                  <p className="tl-msg">{u.message}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div>
          <div className="workbench">
            <section className="workbench-section">
              {panelTitle(<ClipboardCheck size={15} aria-hidden="true" />, 'Confirm details')}
              {!!detailsError && <ErrorBanner error={detailsError} compact />}
              <div className="field">
                <label htmlFor="a-category">Category</label>
                <select id="a-category" value={category} onChange={(e) => setCategory(e.target.value as CategoryId)}>
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="a-severity">Priority</label>
                <select
                  id="a-severity"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as SeverityId | '')}
                >
                  <option value="">Not set</option>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="a-team">Assigned team</label>
                <input
                  id="a-team"
                  type="text"
                  list="team-suggestions"
                  value={team}
                  onChange={(e) => setTeam(e.target.value)}
                  placeholder="e.g. Ward 3 Sanitation Crew"
                  maxLength={80}
                />
                <datalist id="team-suggestions">
                  {teamSuggestions.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
                <p className="hint">Plain text; suggestions come from teams used before.</p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void saveDetails()}
                disabled={detailsBusy || conflict}
              >
                {detailsBusy ? 'Saving…' : 'Save details'}
              </button>
            </section>

            <section className="workbench-section workbench-danger" aria-labelledby="danger-heading">
              {panelTitle(<Trash2 size={15} aria-hidden="true" />, 'Delete report')}
              <p className="hint" style={{ margin: 0 }}>
                Removes this report for every account on every device. The
                timeline, image metadata, re-review request and AI job are
                deleted with it. This action is final in the interface — use it
                for spam, mis-filed or test reports only.
              </p>
              {!!deleteError && <ErrorBanner error={deleteError} compact />}
              {confirmDelete ? (
                <div className="form-actions row">
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => void deleteReport()}
                    disabled={deleteBusy}
                  >
                    {deleteBusy ? 'Deleting…' : 'Yes, delete permanently'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setConfirmDelete(false)}
                    disabled={deleteBusy}
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost-danger btn-sm"
                  onClick={() => setConfirmDelete(true)}
                  disabled={conflict}
                >
                  <Trash2 aria-hidden="true" /> Delete report…
                </button>
              )}
            </section>

            <section className="workbench-section">
              {panelTitle(<Sparkles size={15} aria-hidden="true" />, 'Change status')}
              {!!statusError && <ErrorBanner error={statusError} compact />}
              <p className="small muted" style={{ margin: 0 }}>
                Current status: <strong>{statusLabel(report.status)}</strong>. Allowed next steps are shown.
              </p>
              {allowedNext.length === 0 ? (
                <p className="muted">This status is final. No further transitions are allowed in v1.</p>
              ) : (
                <>
                  <div className="inline-actions">
                    {allowedNext.map((s) => (
                      <button
                        key={s}
                        type="button"
                        className={`btn btn-sm ${targetStatus === s ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setTargetStatus(s)}
                        aria-pressed={targetStatus === s}
                      >
                        {statusLabel(s)}
                      </button>
                    ))}
                  </div>

                  {targetStatus && (
                    <>
                      {(targetStatus === 'assigned' ||
                        (report.assigned_team && targetStatus === 'in_progress')) && (
                        <div className="field">
                          <label htmlFor="t-team">
                            Assigned team{' '}
                            {targetStatus === 'assigned' && <span aria-hidden="true">(required)</span>}
                          </label>
                          <input
                            id="t-team"
                            type="text"
                            value={team}
                            onChange={(e) => setTeam(e.target.value)}
                            maxLength={80}
                            list="team-suggestions"
                          />
                        </div>
                      )}
                      {targetStatus === 'resolved' && (
                        <>
                          <div className="field">
                            <label htmlFor="t-resolution">
                              Resolution note <span aria-hidden="true">(required)</span>
                            </label>
                            <textarea
                              id="t-resolution"
                              value={resolutionNote}
                              onChange={(e) => setResolutionNote(e.target.value)}
                              maxLength={1000}
                              placeholder="What was done to resolve the problem?"
                            />
                            <p className="char-count">{resolutionNote.length}/1000</p>
                          </div>
                          <div className="field">
                            <span className="label">After photo (optional)</span>
                            {resolutionPhoto ? (
                              <div className="photo-preview">
                                <img src={resolutionPhoto.previewUrl} alt="Preview of the resolution photo" />
                                <button
                                  type="button"
                                  className="btn btn-ghost-danger btn-sm"
                                  onClick={() => {
                                    releasePreviewUrl(resolutionPhoto.previewUrl)
                                    setResolutionPhoto(null)
                                  }}
                                >
                                  Remove
                                </button>
                              </div>
                            ) : (
                              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                                <ImagePlus aria-hidden="true" />
                                {photoBusy ? 'Preparing…' : 'Choose a photo'}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  className="visually-hidden"
                                  onChange={(e) => void pickResolutionPhoto(e.target.files?.[0])}
                                />
                              </label>
                            )}
                          </div>
                        </>
                      )}
                      {targetStatus === 'rejected' && (
                        <div className="field">
                          <label htmlFor="t-reject">
                            Rejection reason <span aria-hidden="true">(required)</span>
                          </label>
                          <textarea
                            id="t-reject"
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            maxLength={500}
                            placeholder="Why is this report being rejected?"
                          />
                          <p className="char-count">{rejectionReason.length}/500</p>
                        </div>
                      )}
                      <div className="field">
                        <label htmlFor="t-message">
                          {report.status === 'resolved' && targetStatus === 'in_progress'
                            ? 'Reopen justification (required)'
                            : 'Public update message (optional)'}
                        </label>
                        <textarea
                          id="t-message"
                          value={transitionMessage}
                          onChange={(e) => setTransitionMessage(e.target.value)}
                          maxLength={1000}
                          placeholder={
                            report.status === 'resolved' && targetStatus === 'in_progress'
                              ? 'Why is this report being reopened? Citizens will read this.'
                              : 'An update the citizen will see on the timeline (optional).'
                          }
                        />
                        <p className="char-count">{transitionMessage.length}/1000</p>
                      </div>

                      {needsTeamField && (
                        <p className="error-text">Enter the assigned team before moving to Assigned.</p>
                      )}
                      {needsResolutionNote && (
                        <p className="error-text">Add a resolution note before marking resolved.</p>
                      )}
                      {needsRejectionReason && (
                        <p className="error-text">Add a rejection reason before rejecting.</p>
                      )}
                      {needsReopenJustification && (
                        <p className="error-text">Add a justification before reopening a resolved report.</p>
                      )}

                      {targetStatus === 'rejected' ? (
                        confirmReject ? (
                          <div className="form-actions row">
                            <button
                              type="button"
                              className="btn btn-danger"
                              onClick={() => void performStatusChange()}
                              disabled={statusBusy}
                            >
                              {statusBusy ? 'Working…' : 'Confirm rejection'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => setConfirmReject(false)}
                              disabled={statusBusy}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => setConfirmReject(true)}
                            disabled={statusBusy}
                          >
                            Reject report…
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => void performStatusChange()}
                          disabled={!transitionReady || statusBusy || conflict}
                        >
                          {statusBusy ? 'Working…' : STATUS_ACTION_LABELS[targetStatus] ?? 'Apply status change'}
                        </button>
                      )}
                      <p className="hint">
                        {targetStatus === 'rejected'
                          ? 'Rejection is final in v1 — a confirmation step is required.'
                          : 'The change is saved atomically with a public timeline entry.'}
                      </p>
                    </>
                  )}
                </>
              )}
            </section>

            <section className="workbench-section">
              {panelTitle(<MessageSquare size={15} aria-hidden="true" />, 'Add updates')}
              {!!notesError && <ErrorBanner error={notesError} compact />}
              <div className="field">
                <label htmlFor="n-public">Public update (citizen can read)</label>
                <textarea
                  id="n-public"
                  value={publicMessage}
                  onChange={(e) => setPublicMessage(e.target.value)}
                  maxLength={1000}
                />
              </div>
              <div className="field">
                <label htmlFor="n-internal">
                  <NotebookPen aria-hidden="true" size={16} style={{ verticalAlign: '-3px', marginRight: 6 }} />
                  Internal note (never shown to citizens)
                </label>
                <textarea
                  id="n-internal"
                  value={internalNote}
                  onChange={(e) => setInternalNote(e.target.value)}
                  maxLength={1000}
                />
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void saveNotes()}
                disabled={notesBusy || conflict || (!publicMessage.trim() && !internalNote.trim())}
              >
                {notesBusy ? 'Saving…' : 'Save updates'}
              </button>
            </section>

            <section className="workbench-section">
              {panelTitle(<Sparkles size={15} aria-hidden="true" />, 'AI suggestion')}
              <AISuggestionPanel
                reportId={report.id}
                canRequest={!!report.photo_path}
                photoPresent={!!report.photo_path}
                job={detail.ai_job}
                storedSuggestion={
                  report.ai_processed_at
                    ? {
                        category: report.ai_category ?? undefined,
                        severity: report.ai_severity ?? undefined,
                        description: report.ai_description ?? undefined,
                        is_waste_related: detail.ai_job?.result?.is_waste_related,
                      }
                    : detail.ai_job?.result ?? null
                }
                onUpdated={reload}
              />
            </section>
          </div>

          {detail.review_requests.length > 0 && (
            <section className="panel" style={{ marginTop: 'var(--s4)' }} aria-labelledby="requests-heading">
              <h2
                id="requests-heading"
                style={{ fontSize: 'var(--fs-h3)', fontFamily: 'var(--font)', fontWeight: 800 }}
              >
                Citizen re-review requests
              </h2>
              {!!requestError && <ErrorBanner error={requestError} onRetry={reload} compact />}
              <div className="card-list" style={{ marginTop: 'var(--s3)' }}>
                {detail.review_requests.map((q) => (
                  <div key={q.id} className="review-note">
                    <p className="small muted" style={{ margin: 0 }}>
                      {q.status === 'open' ? 'Open — requested' : `Handled (${q.status})`}{' '}
                      {formatDateTime(q.created_at)}
                      {q.reviewed_at ? ` · handled ${formatDateTime(q.reviewed_at)}` : ''}
                    </p>
                    {q.reason && <p style={{ margin: 0 }}>&ldquo;{q.reason}&rdquo;</p>}
                    {q.status === 'open' && (
                      <div className="inline-actions">
                        {report.status === 'resolved' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => void handleReviewRequest(q.id, 'reopen')}
                          >
                            Reopen to In progress
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => void handleReviewRequest(q.id, 'reviewed')}
                        >
                          Acknowledge
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost-danger btn-sm"
                          onClick={() => void handleReviewRequest(q.id, 'dismissed')}
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  )
}
