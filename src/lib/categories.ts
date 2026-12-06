import type { CategoryId } from './types'

/**
 * Stable category identifiers (must match the database CHECK constraint)
 * with authored, plain-language labels. Labels are shown as radio choices so
 * citizens choose from visible options instead of recalling names.
 */
export const CATEGORIES: ReadonlyArray<{ id: CategoryId; label: string; hint: string }> = [
  {
    id: 'overflowing_bin',
    label: 'Overflowing bin',
    hint: 'A public bin that is full or spilling over',
  },
  {
    id: 'illegal_dumping',
    label: 'Illegal dumping',
    hint: 'Waste dumped where it should not be',
  },
  {
    id: 'uncollected_waste',
    label: 'Uncollected waste',
    hint: 'Household or shop waste that was not picked up',
  },
  {
    id: 'open_burning',
    label: 'Open burning',
    hint: 'Waste being burnt in the open',
  },
  {
    id: 'blocked_drain',
    label: 'Waste blocking a drain',
    hint: 'A drain or gutter clogged with waste',
  },
  {
    id: 'other',
    label: 'Other',
    hint: 'A different waste problem',
  },
]

const CATEGORY_MAP = new Map(CATEGORIES.map((c) => [c.id, c]))

export function categoryLabel(id: string | null | undefined): string {
  if (!id) return 'Uncategorized'
  return CATEGORY_MAP.get(id as CategoryId)?.label ?? id
}

export function isCategoryId(value: unknown): value is CategoryId {
  return typeof value === 'string' && CATEGORY_MAP.has(value as CategoryId)
}
