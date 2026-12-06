import { supabase } from './supabase'
import { env } from './env'

/**
 * Short-lived signed URLs for private report images. Storage RLS still
 * authorizes every createSignedUrl call (owner or admin only), and each URL
 * expires quickly. URLs are cached in memory until shortly before expiry so
 * list views do not re-sign on every render.
 */

const TTL_SECONDS = 600
const CACHE_MARGIN_MS = 60_000

interface CacheEntry {
  url: string
  expiresAt: number
}

const cache = new Map<string, CacheEntry>()

export async function getSignedImageUrl(storagePath: string | null | undefined): Promise<string | null> {
  if (!storagePath) return null

  const cached = cache.get(storagePath)
  const now = Date.now()
  if (cached && cached.expiresAt > now + CACHE_MARGIN_MS) {
    return cached.url
  }

  const { data, error } = await supabase.storage
    .from('report-images')
    .createSignedUrl(storagePath, TTL_SECONDS)

  if (error || !data?.signedUrl) {
    return null
  }

  cache.set(storagePath, { url: data.signedUrl, expiresAt: now + TTL_SECONDS * 1000 })
  return data.signedUrl
}

export function clearSignedUrlCache(storagePath?: string): void {
  if (storagePath) cache.delete(storagePath)
  else cache.clear()
}

export const SIGNED_URL_TTL_SECONDS = TTL_SECONDS
export const MAX_IMAGE_BYTES = env.maxImageBytes
