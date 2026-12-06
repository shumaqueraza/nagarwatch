import { useEffect, useState } from 'react'

/**
 * Tracks whether the on-screen keyboard is covering the lower viewport.
 * Used by the floating dock to move out of the way without losing
 * navigation access (WCAG 2.2 Focus Not Obscured).
 */
export function useKeyboardOpen(): boolean {
  const [keyboardOpen, setKeyboardOpen] = useState(false)

  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return

    const update = () => {
      // When the keyboard opens, the visible viewport shrinks well below the
      // layout viewport height. A conservative threshold avoids flicker.
      const shrunk = viewport.height < window.innerHeight * 0.75
      const offset = Math.abs((viewport.height + (viewport.offsetTop ?? 0)) - window.innerHeight) > 120
      setKeyboardOpen(shrunk && offset)
    }

    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
    }
  }, [])

  return keyboardOpen
}
