import type { CategoryId } from './types'

/** Static SVG glyphs for the home gallery. No image files, no icon font. */

const SVG_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
const SVG_CLOSE = '</svg>'

const PATHS: Record<CategoryId, string> = {
  overflowing_bin: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v5M14 11v5"/><path d="M3 5l2 2M21 5l-2 2"/>',
  illegal_dumping: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/><path d="m9 9 6 6M15 9l-6 6"/>',
  uncollected_waste: '<path d="M6 8h12l-1 12H7z"/><path d="M9 8V5h6v3"/><path d="M9 12c0 2 6 2 6 0M9 16c0 2 6 2 6 0"/>',
  open_burning: '<path d="M12 22c4 0 7-2.8 7-6.5 0-4.5-4.5-6-4-11.5-3 2-5 5-5 8 0 1.5-1 2-2 2-1.2 0-2-1-2-3-1.5 2-2 4.3-2 6C4 19.2 8 22 12 22z"/>',
  blocked_drain: '<path d="M4 6h16v12H4z"/><path d="M8 10h8M8 14h8M4 10h0M4 14h0"/><path d="m5 5 14 14"/>',
  other: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="16" cy="12" r="1"/>',
}

export function categoryIconSvg(id: CategoryId): string {
  return SVG_OPEN + PATHS[id] + SVG_CLOSE
}
