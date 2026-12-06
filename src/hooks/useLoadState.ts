import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * Simple status signal for async page data:
 *   idle -> loading -> ready | error
 */
export type LoadState = 'idle' | 'loading' | 'ready' | 'error'

export function useLoadState(): {
  state: LoadState
  setState: (s: LoadState) => void
  reset: () => void
} {
  const [state, setState] = useState<LoadState>('idle')
  return { state, setState, reset: () => setState('idle') }
}

/** Scroll to top on route change (keeps mobile flows predictable). */
export function useScrollTopOnNavigate(): void {
  const location = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [location.pathname])
}
