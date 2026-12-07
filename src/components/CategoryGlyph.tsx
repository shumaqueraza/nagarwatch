import { categoryIconSvg } from '../lib/categoryIcons'
import type { CategoryId } from '../lib/types'

export interface CategoryGlyphProps {
  category: CategoryId
  /** `tile` is the larger recessed tile used in lists and queue cards. */
  variant?: 'tile' | 'inline'
}

/**
 * Minimal line glyph for a waste category. Decorative by default: the visible
 * category label always travels with it, so the icon is not the only cue.
 */
export function CategoryGlyph({ category, variant = 'tile' }: CategoryGlyphProps) {
  if (variant === 'inline') {
    return (
      <span
        className="cat-glyph-inline"
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: categoryIconSvg(category) }}
      />
    )
  }
  return (
    <span
      className="gallery-icon cat-glyph"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: categoryIconSvg(category) }}
    />
  )
}