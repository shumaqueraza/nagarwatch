import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { StatusBadge } from '../StatusBadge'
import type { StatusId } from '../../lib/types'
import { STATUS_LABELS } from '../../lib/status'

describe('StatusBadge', () => {
  it.each(Object.entries(STATUS_LABELS))('shows the readable label for %s', (status, label) => {
    render(<StatusBadge status={status as StatusId} />)
    expect(screen.getByText(label)).toBeInTheDocument()
    // Text label present: status is never conveyed by color alone.
    expect(screen.getByText(label).textContent).toBe(label)
  })

  it('uses a tone class for color support (not the only channel)', () => {
    const { container } = render(<StatusBadge status="resolved" />)
    expect(container.firstChild).toHaveClass('badge')
    expect(container.firstChild).toHaveClass('tone-resolved')
    expect(screen.getByText('Resolved')).toBeInTheDocument()
  })
})
