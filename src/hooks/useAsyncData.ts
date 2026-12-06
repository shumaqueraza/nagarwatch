import { useCallback, useEffect, useRef, useState } from 'react'

export interface AsyncData<T> {
  data: T | null
  error: unknown
  loading: boolean
  /** Refetch from the beginning (event-handler safe). */
  reload: () => void
  /** Merge local updates into the cached data (event-handler safe). */
  setData: (updater: (prev: T | null) => T | null) => void
}

/**
 * Standard data-loading hook for pages: state changes happen only inside
 * promise callbacks (never synchronously in the effect body), so renders
 * stay predictable and the react-hooks set-state-in-effect rule is satisfied.
 */
export function useAsyncData<T>(fetcher: () => Promise<T>, deps: readonly unknown[]): AsyncData<T> {
  const [state, setState] = useState<{ loading: boolean; data: T | null; error: unknown }>({
    loading: true,
    data: null,
    error: null,
  })
  const [tick, setTick] = useState(0)

  // Keep the latest fetcher without touching refs during render
  // (assigned in an effect that always runs before the fetch effect below).
  const fetcherRef = useRef(fetcher)
  useEffect(() => {
    fetcherRef.current = fetcher
  })

  useEffect(() => {
    let active = true
    void fetcherRef.current().then(
      (data) => {
        if (active) setState({ loading: false, data, error: null })
      },
      (error) => {
        if (active) setState({ loading: false, data: null, error })
      },
    )
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  const reload = useCallback(() => {
    setState((prev) => ({ loading: true, data: prev.data, error: null }))
    setTick((t) => t + 1)
  }, [])

  const setData = useCallback((updater: (prev: T | null) => T | null) => {
    setState((prev) => ({ loading: false, data: updater(prev.data), error: null }))
  }, [])

  return { data: state.data, error: state.error, loading: state.loading, reload, setData }
}
