import { NavLink } from 'react-router-dom'
import { useKeyboardOpen } from '../hooks/useKeyboardOpen'
import type { DockItem } from '../lib/navigation'

interface FloatingDockProps {
  items: DockItem[]
  label: string
}

/**
 * Mobile floating dock: a fixed navigation with icon + visible text label
 * for every destination (never icon-only), aria-current for the active page,
 * safe-area padding, and it slides away while the keyboard is open so it
 * never covers focused form controls (WCAG 2.2 Focus Not Obscured).
 */
export function FloatingDock({ items, label }: FloatingDockProps) {
  const keyboardOpen = useKeyboardOpen()

  return (
    <div
      className={`dock-wrap${keyboardOpen ? ' keyboard-open' : ''}`}
      // The dock stays in the accessibility tree while hidden so keyboard and
      // screen-reader users never lose navigation access.
      aria-hidden={keyboardOpen || undefined}
    >
      <nav className="dock" aria-label={label}>
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={`dock-item${item.primary ? ' dock-item-primary' : ''}`}
          >
            <item.icon aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
