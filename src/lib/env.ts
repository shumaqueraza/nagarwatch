/**
 * Browser environment configuration. All values are public by design:
 * the Supabase anon/publishable key is safe to expose to every visitor.
 * Secrets (service-role key, Gemini API key) live only in Edge Function
 * secrets - they can never appear in a VITE_ variable.
 */

function requireEnv(name: string): string {
  const value = import.meta.env[name]
  if (!value) {
    throw new Error(
      `Missing required environment variable ${name}. ` +
        'Copy .env.example to .env.local and fill in your Supabase project URL and anon key (see SETUP_GUIDE.md).',
    )
  }
  return value
}

function optionalNumber(name: string, fallback: number): number {
  const raw = import.meta.env[name]
  const parsed = typeof raw === 'string' ? Number.parseFloat(raw) : Number.NaN
  return Number.isFinite(parsed) ? parsed : fallback
}

export const env = {
  supabaseUrl: requireEnv('VITE_SUPABASE_URL'),
  supabaseAnonKey: requireEnv('VITE_SUPABASE_ANON_KEY'),

  mapTileUrl: import.meta.env.VITE_MAP_TILE_URL ?? 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  mapAttribution: '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>',
  defaultMapCenter: [
    optionalNumber('VITE_DEFAULT_MAP_LAT', 20.5937),
    optionalNumber('VITE_DEFAULT_MAP_LNG', 78.9629),
  ] as [number, number],
  defaultMapZoom: optionalNumber('VITE_DEFAULT_MAP_ZOOM', 5),

  // Image pipeline configuration (all processing happens in the browser
  // with the native Canvas API; the output is always a JPEG).
  imageMaxDimension: optionalNumber('VITE_IMAGE_MAX_DIMENSION', 1600),
  imageJpegQuality: optionalNumber('VITE_IMAGE_JPEG_QUALITY', 0.82),

  maxImageBytes: 5 * 1024 * 1024, // 5 MB per upload, enforced again by Storage
} as const
