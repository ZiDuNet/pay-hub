/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import {
  Activity,
  Box,
  ClipboardList,
  CreditCard,
  FileText,
  FlaskConical,
  Key,
  LayoutDashboard,
  ListTodo,
  MessageSquare,
  PlugZap,
  Radio,
  ServerCog,
  Settings,
  ShieldCheck,
  Ticket,
  User,
  Users,
  Wallet,
  Workflow,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import type {
  NavLink,
  SidebarBadges,
  SidebarData,
} from '@/components/layout/types'
import { ADMIN_EXTENSIONS } from '@/features/admin-extensions/registry'
import { useCustomMenus } from '@/features/custom-menus/hooks'
import { resolveMenuIcon } from '@/features/custom-menus/menu-icon'
import type {
  CustomMenuItem,
  MenuRole,
} from '@/features/custom-menus/types'
import { ROLE } from '@/lib/roles'

/**
 * Root navigation groups for the application sidebar.
 *
 * These are shown when the URL does not match any nested sidebar view
 * registered in `layout/lib/sidebar-view-registry.ts`.
 */
const MENU_ROLE_VALUES: Record<MenuRole, number> = {
  guest: ROLE.GUEST,
  user: ROLE.USER,
  admin: ROLE.ADMIN,
}

/**
 * Translate one operator-defined entry into a sidebar link.
 *
 * `route` entries point at SPA paths, `link` entries open a new tab, and
 * `iframe` entries land on the in-app embed page keyed by menu id.
 */
function toNavLink(menu: CustomMenuItem): NavLink {
  const base = {
    title: menu.title,
    icon: resolveMenuIcon(menu.icon),
    ...(menu.minRole ? { requiredRole: MENU_ROLE_VALUES[menu.minRole] } : {}),
  }

  if (menu.type === 'link') {
    return { ...base, url: menu.url, external: true }
  }

  // `html` entries carry their document inline and are served by the same
  // embed route, so both kinds land on /embed/:id.
  if (menu.type === 'iframe' || menu.type === 'html') {
    return { ...base, url: `/embed/${menu.id}` }
  }

  return { ...base, url: menu.url }
}

export function useSidebarData(badges: SidebarBadges = {}): SidebarData {
  const { t } = useTranslation()
  const customMenus = useCustomMenus()

  const extraAdminItems = ADMIN_EXTENSIONS.filter(
    (extension) => extension.enabled !== false
  ).map((extension) => {
    const badge =
      extension.id === 'tickets' ? badges.ticketsAdmin : undefined

    return {
      title: t(extension.titleKey),
      url: extension.url,
      icon: extension.icon,
      requiredRole: extension.requiredRole,
      ...(badge ? { badge } : {}),
    }
  })

  const customGroups = customMenus.groups
    .filter((group) => group.menus.some((menu) => menu.enabled !== false))
    .sort((a, b) => (a.order ?? 100) - (b.order ?? 100))
    .map((group) => ({
      id: group.id,
      title: group.title,
      items: group.menus
        .filter((menu) => menu.enabled !== false)
        .map((menu) => toNavLink(menu)),
    }))

  return {
    navGroups: [
      {
        id: 'chat',
        title: t('Chat'),
        items: [
          {
            title: t('Playground'),
            url: '/playground',
            icon: FlaskConical,
          },
          {
            title: t('Chat'),
            icon: MessageSquare,
            type: 'chat-presets',
          },
        ],
      },
      {
        id: 'general',
        title: t('General'),
        items: [
          {
            title: t('Dashboard Overview'),
            url: '/dashboard/overview',
            icon: Activity,
          },
          {
            title: t('Dashboard'),
            url: '/dashboard/models',
            icon: LayoutDashboard,
          },
          {
            title: t('API Keys'),
            url: '/keys',
            icon: Key,
          },
          {
            title: t('Usage Logs'),
            url: '/usage-logs/common',
            icon: FileText,
          },
          {
            title: t('Task Logs'),
            url: '/usage-logs/task',
            activeUrls: ['/usage-logs/drawing'],
            configUrls: ['/usage-logs/drawing', '/usage-logs/task'],
            icon: ListTodo,
          },
          {
            title: t('Audit Logs'),
            url: '/usage-logs/audit',
            icon: ClipboardList,
          },
        ],
      },
      {
        id: 'personal',
        title: t('Personal'),
        items: [
          {
            title: t('Wallet'),
            url: '/wallet',
            icon: Wallet,
          },
          {
            title: t('My tickets'),
            url: '/tickets',
            icon: Ticket,
            ...(badges.tickets ? { badge: badges.tickets } : {}),
          },
          {
            title: t('Profile'),
            url: '/profile',
            icon: User,
          },
          {
            title: t('Security & Access'),
            url: '/security',
            icon: ShieldCheck,
          },
        ],
      },
      {
        id: 'admin',
        title: t('Admin'),
        items: [
          {
            title: t('Channels'),
            url: '/channels',
            icon: Radio,
          },
          {
            title: t('Models'),
            url: '/models/metadata',
            icon: Box,
          },
          {
            title: t('Users'),
            url: '/users',
            icon: Users,
          },
          {
            title: t('Redemption Codes'),
            url: '/redemption-codes',
            icon: Ticket,
          },
          {
            title: t('Subscriptions'),
            url: '/subscriptions',
            icon: CreditCard,
          },
          {
            title: t('System Info'),
            url: '/system-info',
            icon: ServerCog,
            requiredRole: ROLE.SUPER_ADMIN,
          },
          {
            title: t('Plugins'),
            url: '/task-plugins',
            icon: PlugZap,
            requiredRole: ROLE.SUPER_ADMIN,
          },
          {
            title: t('Request processing'),
            url: '/request-processing',
            icon: Workflow,
            requiredRole: ROLE.SUPER_ADMIN,
          },
          {
            title: t('System Settings'),
            url: '/system-settings/site',
            activeUrls: ['/system-settings'],
            icon: Settings,
            requiredRole: ROLE.SUPER_ADMIN,
            // Model pricing lives in System Settings.
            badge: badges.modelPricing,
          },
          ...extraAdminItems,
        ],
      },
      // Operator-defined groups last: they should never push built-in
      // navigation out of position.
      ...customGroups,
    ],
  }
}
