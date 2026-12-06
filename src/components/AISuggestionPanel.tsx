import { useId, useState } from 'react'
import { Sparkles } from 'lucide-react'
import { categoryLabel } from '../lib/categories'
import { statusLabel } from '../lib/status'
import { requestAiAnalysis } from '../lib/api/ai'
import { AppError, retryAfterText } from '../lib/errors'
import type { AiJob, AiSuggestionRecord } from '../lib/types'

export interface AISuggestionPanelProps {
  reportId: string
  /** Whether the current user owns the report (owner or admin may request). */
  canRequest: boolean
  photoPresent: boolean
  job: AiJob | null
  storedSuggestion: AiSuggestionRecord | null
  onUpdated: () => void
}

/**
 * Explicit, consent-based Gemini analysis. The request is never automatic:
 * the user must check the consent box and press the button. The consent text
 * discloses Google's free-tier data-use terms. AI output appears only inside
 * this labeled "unverified suggestion" area and never becomes UI copy.
 */
export function AISuggestionPanel({ reportId, canRequest, photoPresent, job, storedSuggestion, onUpdated }: AISuggestionPanelProps) {
  const consentId = useId()
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<AppError | null>(null)
  const [localSuggestion, setLocalSuggestion] = useState<AiSuggestionRecord | null>(null)

  const suggestion = localSuggestion ?? storedSuggestion
  const jobFailed = job?.status === 'failed'
  const jobDone = job?.status === 'completed' || (!!suggestion && !job)
  const processing = job?.status === 'processing' || job?.status === 'pending' || busy

  if (!canRequest && !job && !storedSuggestion) {
    return null
  }

  const run = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await requestAiAnalysis(reportId, true)
      setLocalSuggestion(res.suggestion)
      onUpdated()
    } catch (err) {
      setError(err instanceof AppError ? err : new AppError('INTERNAL', 'The AI analysis could not be completed. Please try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="ai-panel" aria-labelledby={`ai-heading-${reportId}`}>
      <div className="ai-head">
        <Sparkles aria-hidden="true" size={18} />
        <h3 id={`ai-heading-${reportId}`}>AI suggestion</h3>
        <span className="ai-tag">Unverified suggestion</span>
      </div>

      {suggestion ? (
        <>
          <div className="ai-facts">
            <div className="fact-row">
              <span className="fact-key">Suggested category</span>
              <span>{categoryLabel(suggestion.category)}</span>
            </div>
            <div className="fact-row">
              <span className="fact-key">Suggested priority</span>
              <span className={`sev sev-${suggestion.severity ?? ''}`}>{suggestion.severity ?? 'unknown'}</span>
            </div>
            <div className="fact-row">
              <span className="fact-key">Photo shows waste</span>
              <span>{suggestion.is_waste_related ? 'Yes (visual estimate)' : 'Not clearly'}</span>
            </div>
            {suggestion.description && (
              <div className="fact-row">
                <span className="fact-key">Visual note</span>
                <span>{suggestion.description}</span>
              </div>
            )}
          </div>
          <p className="hint" style={{ marginBottom: 0 }}>
            This is an automated visual estimate. It is not a decision - the
            municipal team confirms the category and priority after review.
          </p>
        </>
      ) : processing ? (
        <div className="loading" role="status" aria-live="polite">
          <span className="spinner" aria-hidden="true" />
          Analyzing the photo…
        </div>
      ) : jobFailed ? (
        <>
          <p className="hint" style={{ marginTop: 0 }}>
            The analysis could not be completed
            {job?.error_code === 'AI_QUOTA_EXCEEDED' || job?.error_code === 'PROVIDER_QUOTA'
              ? ' because the AI quota is exhausted. Manual review continues as usual.'
              : '. You can try again, and manual review continues as usual.'}
          </p>
          {canRequest && photoPresent && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void run()} disabled={!consent}>
              Try analysis again
            </button>
          )}
        </>
      ) : canRequest && photoPresent ? (
        <>
          <div className="consent-row">
            <input
              id={consentId}
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <label htmlFor={consentId} style={{ margin: 0 }}>
              I agree that this report&apos;s photo may be sent to Google Gemini
              for analysis. On the Gemini free tier, Google may use submitted
              content to improve its products. This is optional - you can skip
              it and the team will review the photo manually.
            </label>
          </div>
          <div style={{ marginTop: 'var(--s3)' }}>
            <button type="button" className="btn btn-secondary" onClick={() => void run()} disabled={!consent}>
              Analyze my photo with AI
            </button>
          </div>
        </>
      ) : (
        <p className="hint" style={{ marginBottom: 0 }}>
          No AI analysis has been run for this report.
        </p>
      )}

      {error && (
        <p className="error-text" role="alert" style={{ marginTop: 'var(--s3)' }}>
          {error.message}
          {retryAfterText(error.retryAfterSeconds)}
        </p>
      )}
      {jobDone && (
        <p className="visually-hidden">{`AI analysis completed. Suggested category ${categoryLabel(suggestion?.category)}. Suggested priority ${statusLabel(suggestion?.severity)}.`}</p>
      )}
    </section>
  )
}
