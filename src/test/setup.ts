import '@testing-library/jest-dom/vitest'
import { afterEach, vi } from 'vitest'
import { cleanup } from '@testing-library/react'

// Provide placeholder public env values so module imports that read env at
// load time (supabase client, env.ts) work in tests.
const importMeta = import.meta as { env: Record<string, string | undefined> }
importMeta.env.VITE_SUPABASE_URL ??= 'https://test-project.supabase.co'
importMeta.env.VITE_SUPABASE_ANON_KEY ??= 'test-anon-key'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

// jsdom lacks the visual viewport API used by the keyboard-visibility hook.
if (typeof window !== 'undefined' && !window.visualViewport) {
  Object.defineProperty(window, 'visualViewport', {
    writable: true,
    value: {
      height: window.innerHeight,
      addEventListener: () => {},
      removeEventListener: () => {},
    },
  })
}

// jsdom lacks Leaflet's canvas/WebGL-free requirements, but matchMedia is
// needed by some responsive helpers.
if (typeof window !== 'undefined' && !window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeEventListener: () => {},
      addEventListener: () => {},
      dispatchEvent: () => false,
      removeListener: () => {},
    }),
  })
}
