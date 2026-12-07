/**
 * Shared NagarWatch brand mark: a clay pin with leaf veins on a warm
 * cream tile. Single source of truth so the palette stays consistent.
 */
export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#f3ead8" />
      <rect x="1" y="1" width="62" height="62" rx="17" fill="none" stroke="#e2d3b4" strokeWidth="1.5" />
      <path d="M32 10c-10 6.5-15.5 14-15.5 22.5a15.5 15.5 0 0 0 31 0C47.5 24 42 16.5 32 10z" fill="#7d9c66" />
      <path d="M32 20v27M32 31l-7.5-5.5M32 40l8.5-6.5" stroke="#f6f2e8" strokeWidth="3.2" strokeLinecap="round" fill="none" />
    </svg>
  )
}
