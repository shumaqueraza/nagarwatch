import { env } from './env'
import { validatePhotoFile } from './validation'

/**
 * Browser-native image pipeline (Canvas API only - no third-party services):
 *   1. validate the claimed type/size,
 *   2. decode the REAL content (a file that cannot decode is not an image),
 *   3. re-draw onto a canvas scaled to <= maxDimension on the longest edge
 *      while preserving aspect ratio,
 *   4. re-encode as JPEG at a configurable quality.
 *
 * Re-encoding through the canvas strips EXIF metadata - including GPS
 * coordinates - from the uploaded copy, and guarantees the stored object is
 * a real JPEG that matches the Storage bucket's MIME policy.
 */

export interface ProcessedImage {
  blob: Blob
  previewUrl: string
  width: number
  height: number
  byteSize: number
}

/** Yield to the event loop so long decodes do not freeze the interface. */
function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

async function decodeImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  // Preferred path: async, off-main-thread decode, honours EXIF orientation.
  if ('createImageBitmap' in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      // fall through to <img> decoding
    }
  }
  const objectUrl = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('decode failed'))
      img.src = objectUrl
    })
    return img
  } finally {
    URL.revokeObjectURL(objectUrl)
  }
}

function toCanvas(source: ImageBitmap | HTMLImageElement, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source as CanvasImageSource, 0, 0, width, height)
  return canvas
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob && blob.type === 'image/jpeg' && blob.size > 0) {
          resolve(blob)
        } else {
          reject(new Error('jpeg encode failed'))
        }
      },
      'image/jpeg',
      quality,
    )
  })
}

/**
 * Process a chosen file into the upload-ready JPEG.
 * Throws Error with an authored, user-facing message on validation failure.
 */
export async function processImageFile(file: File): Promise<ProcessedImage> {
  const check = validatePhotoFile(file)
  if (!check.ok) {
    throw new Error(check.error ?? 'Choose a JPG, PNG or WebP image.')
  }

  await yieldToUi()

  let source: ImageBitmap | HTMLImageElement
  try {
    source = await decodeImage(file)
  } catch {
    throw new Error('That file could not be opened as an image. Choose a JPG, PNG or WebP photo.')
  }

  const srcWidth = 'width' in source ? source.width : 0
  const srcHeight = 'height' in source ? source.height : 0
  if (!srcWidth || !srcHeight) {
    throw new Error('That file could not be opened as an image. Choose a JPG, PNG or WebP photo.')
  }

  const maxDim = env.imageMaxDimension
  const scale = Math.min(1, maxDim / Math.max(srcWidth, srcHeight))
  const width = Math.max(1, Math.round(srcWidth * scale))
  const height = Math.max(1, Math.round(srcHeight * scale))

  await yieldToUi()

  const canvas = toCanvas(source, width, height)
  if ('close' in source && typeof source.close === 'function') source.close()

  const quality = Math.min(1, Math.max(0.3, env.imageJpegQuality))
  let blob: Blob
  try {
    blob = await canvasToJpeg(canvas, quality)
  } catch {
    throw new Error('The photo could not be prepared for upload. Try a different image.')
  }

  // Quality may leave an unexpectedly large file; re-encode once, lower.
  if (blob.size > env.maxImageBytes) {
    blob = await canvasToJpeg(canvas, Math.max(0.4, quality - 0.25))
    if (blob.size > env.maxImageBytes) {
      throw new Error('The photo is too large even after compression. Choose a smaller image.')
    }
  }

  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    width,
    height,
    byteSize: blob.size,
  }
}

/** Release a preview URL created by processImageFile. */
export function releasePreviewUrl(previewUrl: string): void {
  if (previewUrl.startsWith('blob:')) URL.revokeObjectURL(previewUrl)
}

/** Deterministic private-storage object path for a report image. */
export function reportImagePath(userId: string, reportId: string, kind: 'before' | 'after'): string {
  return `${userId}/${reportId}/${kind}.jpg`
}
