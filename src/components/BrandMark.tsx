/**
 * Shared NagarWatch brand mark: an olive clay pin with leaf veins on a warm
 * cream tile. One source of truth for the mark across the app and auth.
 */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="nw-brand-tile" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff9ed" />
          <stop offset="1" stopColor="#ecdfc7" />
        </linearGradient>
        <linearGradient id="nw-brand-pin" x1="0" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="#8aa473" />
          <stop offset="1" stopColor="#5b7350" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="19" fill="url(#nw-brand-tile)" />
      <rect x="1" y="1" width="62" height="62" rx="18" fill="none" stroke="#d8c8ac" strokeWidth="1.4" />
      <path
        d="M32 9.5c-10.2 6.8-15.8 14.3-15.8 23a15.8 15.8 0 0 0 31.6 0C47.8 23.8 42.2 16.3 32 9.5z"
        fill="url(#nw-brand-pin)"
      />
      <path d="M32 20.5v27M32 31l-8-6M32 40l9-7" stroke="#f8f1e2" strokeWidth="3.2" strokeLinecap="round" fill="none" />
    </svg>
  )
}
