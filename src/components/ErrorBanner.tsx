import { AlertTriangle } from 'lucide-react'
import { AppError } from '../lib/errors'

interface ErrorBannerProps {
  error: unknown
  onRetry?: () => void
  retryLabel?: string
  compact?: boolean
}

/** Authored, recoverable error display: what happened + how to continue. */
export function ErrorBanner({ error, onRetry, retryLabel = 'Try again', compact = false }: ErrorBannerProps) {
  const message =
    error instanceof AppError
      ? error.message
      : error instanceof Error
        ? 'Something went wrong. Please try again.'
        : String(error)

  return (
    <div role="alert" className={`banner banner-error${compact ? ' compact' : ''}`}>
      <AlertTriangle aria-hidden="true" />
      <div className="banner-body">
        <strong>{message}</strong>
        {onRetry && (
          <div className="banner-actions">
            <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
              {retryLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
