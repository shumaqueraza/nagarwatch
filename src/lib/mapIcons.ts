import type { StatusId } from './types'

/**
 * Static SVG markup for Leaflet divIcon markers. No image files, no external
 * icon font. Statuses keep their colour and text label, and add a shape cue.
 */

const SVG_OPEN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
const SVG_CLOSE = '</svg>'

const STATUS_PATHS: Record<StatusId, string> = {
  pending: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  assigned: '<path d="M8 4h8v3H8z"/><path d="M7 6H5v14h14V6h-2"/><path d="m9 14 2 2 4-4"/>',
  in_progress: '<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-3 3-3-3z"/>',
  resolved: '<path d="m5 13 4 4L19 7"/>',
  rejected: '<path d="M6 6l12 12M18 6 6 18"/>',
}

export function statusIconSvg(status: StatusId): string {
  return SVG_OPEN + STATUS_PATHS[status] + SVG_CLOSE
}

export function statusMarkerHtml(status: StatusId): string {
  return `<span class="map-marker map-marker-${status}">${statusIconSvg(status)}</span>`
}

export const locationMarkerHtml =
  '<span class="map-marker map-marker-location">' +
  SVG_OPEN +
  '<path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5"/>' +
  SVG_CLOSE +
  '</span>'
