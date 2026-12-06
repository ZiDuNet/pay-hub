import { LifeBuoy, Menu, type LucideIcon } from 'lucide-react'

import { ROLE } from '@/lib/roles'

/**
 * Admin-console entries contributed by this fork.
 *
 * Kept as data instead of being inlined into `use-sidebar-data` so that adding
 * a back-office screen is a one-line change here, and so the list can later be
 * gated by a runtime flag without touching the sidebar builder.
 */
export type AdminExtension = {
  id: string
  /** i18n key (English source string). */
  titleKey: string
  url: string
  icon: LucideIcon
  requiredRole?: number
  enabled?: boolean
}

export const ADMIN_EXTENSIONS: AdminExtension[] = [
  {
    id: 'custom-menus',
    titleKey: 'Custom Menus',
    url: '/admin/custom-menus',
    icon: Menu,
    requiredRole: ROLE.ADMIN,
  },
  {
    id: 'tickets',
    titleKey: 'Support Tickets',
    url: '/admin/tickets',
    icon: LifeBuoy,
    requiredRole: ROLE.ADMIN,
    // Enabled when the ticket module lands.
    enabled: false,
  },
]
