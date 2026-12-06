import { CATEGORY_IDS } from './types'

export const DESCRIPTION_MAX = 500
export const LANDMARK_MAX = 120
export const DISPLAY_NAME_MAX = 60

export interface ReportDraft {
  category: string
  latitude: number | null
  longitude: number | null
  description: string
  landmark: string
}

/** Pure validation for the new-report form. Returns field-keyed errors. */
export function validateReportDraft(draft: ReportDraft): Partial<Record<keyof ReportDraft, string>> {
  const errors: Partial<Record<keyof ReportDraft, string>> = {}

  if (!CATEGORY_IDS.includes(draft.category as never)) {
    errors.category = 'Choose the problem category.'
  }

  if (
    draft.latitude === null ||
    draft.longitude === null ||
    !Number.isFinite(draft.latitude) ||
    !Number.isFinite(draft.longitude) ||
    draft.latitude < -90 ||
    draft.latitude > 90 ||
    draft.longitude < -180 ||
    draft.longitude > 180
  ) {
    errors.latitude = 'Choose the location on the map. You can use "Use my location" or tap the map.'
  }

  if (draft.description.length > DESCRIPTION_MAX) {
    errors.description = `The description is limited to ${DESCRIPTION_MAX} characters.`
  }

  if (draft.landmark.length > LANDMARK_MAX) {
    errors.landmark = `The landmark is limited to ${LANDMARK_MAX} characters.`
  }

  return errors
}

const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export interface PhotoFileInfo {
  ok: boolean
  error?: string
}

/** Pre-decode validation of a chosen photo (type + size). Content itself is
 * validated by actually decoding it in the image pipeline. */
export function validatePhotoFile(file: File): PhotoFileInfo {
  if (!(ALLOWED_PHOTO_TYPES as readonly string[]).includes(file.type)) {
    return { ok: false, error: 'Choose a JPG, PNG or WebP image.' }
  }
  if (file.size > 5 * 1024 * 1024) {
    return { ok: false, error: 'The photo is larger than 5 MB. Choose a smaller image.' }
  }
  if (file.size === 0) {
    return { ok: false, error: 'That file is empty. Choose a different image.' }
  }
  return { ok: true }
}

export function validateDisplayName(name: string): string | null {
  const trimmed = name.trim()
  if (trimmed.length < 1) return 'Enter a display name.'
  if (trimmed.length > DISPLAY_NAME_MAX) return `The display name is limited to ${DISPLAY_NAME_MAX} characters.`
  return null
}

export function validateEmail(email: string): string | null {
  if (!email.trim()) return 'Enter your email address.'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.'
  return null
}

export function validatePassword(password: string): string | null {
  if (password.length < 8) return 'Use at least 8 characters for your password.'
  if (password.length > 72) return 'Passwords are limited to 72 characters.'
  return null
}

/** Authored messages for auth failures from Supabase. */
export function authErrorMessage(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return 'Email or password is incorrect.'
  if (m.includes('user already registered') || m.includes('already been registered')) {
    return 'An account with this email already exists. Sign in instead.'
  }
  if (m.includes('email not confirmed')) return 'Please confirm your email first, then sign in.'
  if (m.includes('password should be at least')) return 'Use at least 8 characters for your password.'
  if (m.includes('rate limit')) {
    return 'Too many attempts. Please wait a few minutes and try again.'
  }
  if (m.includes('failed to fetch') || m.includes('network')) {
    return 'We could not reach the server. Check your connection and try again.'
  }
  return message || 'Something went wrong. Please try again.'
}
