import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { FloatingDock } from '../FloatingDock'
import { ADMIN_DOCK_ITEMS, CITIZEN_DOCK_ITEMS } from '../../lib/navigation'

function renderDock(items = CITIZEN_DOCK_ITEMS, current = '/') {
  return render(
    <MemoryRouter initialEntries={[current]}>
      <FloatingDock items={items} label="Primary" />
    </MemoryRouter>,
  )
}

describe('FloatingDock (PRD Part D1 / J4)', () => {
  it('renders every citizen destination with a visible text label', () => {
    renderDock()
    for (const item of CITIZEN_DOCK_ITEMS) {
      expect(screen.getByText(item.label)).toBeInTheDocument()
    }
    expect(screen.getByText('Home')).toBeInTheDocument()
    expect(screen.getByText('My reports')).toBeInTheDocument()
    expect(screen.getByText('Report')).toBeInTheDocument()
    expect(screen.getByText('Profile')).toBeInTheDocument()
  })

  it('links every item to its route', () => {
    renderDock()
    expect(screen.getByRole('link', { name: /Home/ })).toHaveAttribute('href', '/home')
    expect(screen.getByRole('link', { name: /My reports/ })).toHaveAttribute('href', '/reports')
    expect(screen.getByRole('link', { name: /Report/ })).toHaveAttribute('href', '/report/new')
    expect(screen.getByRole('link', { name: /Profile/ })).toHaveAttribute('href', '/profile')
  })

  it('marks only the current destination with aria-current="page"', () => {
    renderDock(CITIZEN_DOCK_ITEMS, '/reports')
    const current = screen.getByRole('link', { name: /My reports/ })
    expect(current).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: /^Home/ })).not.toHaveAttribute('aria-current')
  })

  it('exposes a labeled navigation landmark', () => {
    renderDock()
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument()
  })

  it('renders the admin dock with the four admin destinations (no Report action)', () => {
    renderDock(ADMIN_DOCK_ITEMS, '/admin')
    expect(screen.getByText('Overview')).toBeInTheDocument()
    expect(screen.getByText('Reports')).toBeInTheDocument()
    expect(screen.getByText('Map')).toBeInTheDocument()
    expect(screen.getByText('Account')).toBeInTheDocument()
    expect(screen.queryByText('Report a problem')).not.toBeInTheDocument()
  })

  it('keeps navigation in the DOM (never removed from the accessibility tree)', () => {
    renderDock()
    // The keyboard-open state only hides the dock visually (CSS transform);
    // the navigation stays present so keyboard and screen-reader users
    // never lose access (WCAG 2.2 Focus Not Obscured).
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument()
  })
})
