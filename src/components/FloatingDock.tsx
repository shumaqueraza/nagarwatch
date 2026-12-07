import { NavLink } from 'react-router-dom'
import { useKeyboardOpen } from '../hooks/useKeyboardOpen'
import type { DockItem } from '../lib/navigation'

interface FloatingDockProps {
  items: DockItem[]
  label: string
}

/**
 * The only in-app navigation: a floating clay tray with icon + visible text
 * label for every destination, aria-current on the active page, safe-area
 * padding, and a slide-away state while the on-screen keyboard is open so it
 * never covers a focused field (WCAG 2.2 Focus Not Obscured).
 */
export function FloatingDock({ items, label }: FloatingDockProps) {
  const keyboardOpen = useKeyboardOpen()

  return (
    <div className={`dock-wrap${keyboardOpen ? ' keyboard-open' : ''}`}>
      <nav className="dock" aria-label={label}>
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `dock-item${item.primary ? ' dock-item-primary' : ''}${isActive ? ' active' : ''}`
            }
          >
            <item.icon aria-hidden="true" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
