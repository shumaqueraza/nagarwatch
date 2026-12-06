import { ClipboardList, Home, MapPin, PlusCircle, User } from 'lucide-react'

/** Shared navigation destinations (imported by components and tests). */
export interface DockItem {
  to: string
  label: string
  icon: typeof Home
  primary?: boolean
  end?: boolean
}

export const CITIZEN_DOCK_ITEMS: DockItem[] = [
  { to: '/home', label: 'Home', icon: Home, end: true },
  { to: '/reports', label: 'My reports', icon: ClipboardList },
  { to: '/report/new', label: 'Report', icon: PlusCircle, primary: true },
  { to: '/profile', label: 'Profile', icon: User },
]

export const ADMIN_DOCK_ITEMS: DockItem[] = [
  { to: '/admin', label: 'Overview', icon: Home, end: true },
  { to: '/admin/reports', label: 'Reports', icon: ClipboardList },
  { to: '/admin/map', label: 'Map', icon: MapPin },
  { to: '/admin/account', label: 'Account', icon: User },
]
