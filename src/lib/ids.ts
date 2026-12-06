/** Short public reference shown in lists, e.g. NW-3F2A9C1B. */
export function shortId(id: string): string {
  return `NW-${id.slice(0, 8).toUpperCase()}`
}
