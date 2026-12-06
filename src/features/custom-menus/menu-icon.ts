import {
  Activity,
  AlertCircle,
  Bell,
  BookOpen,
  Circle,
  Cloud,
  Database,
  Download,
  ExternalLink,
  FileText,
  Gift,
  GitCommitHorizontal,
  Globe,
  HelpCircle,
  Info,
  LifeBuoy,
  Link as LinkIcon,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Server,
  Settings,
  Shield,
  Star,
  Upload,
  User,
  Users,
  Wrench,
  Zap,
  type LucideIcon,
} from 'lucide-react'

/**
 * Resolvable icon names.
 *
 * The full set stays available so older configurations keep rendering after the
 * picker is trimmed; only `MENU_ICON_OPTIONS` drives the dropdown.
 *
 * Importing the whole `lucide-react` barrel would add roughly 1 MB for a
 * feature that needs a handful of icons, so this list is explicit. Unknown
 * names degrade to `Circle` instead of breaking the sidebar.
 */
const MENU_ICONS: Record<string, LucideIcon> = {
  Activity,
  AlertCircle,
  Bell,
  BookOpen,
  Circle,
  Cloud,
  Database,
  Download,
  ExternalLink,
  FileText,
  Gift,
  GitCommitHorizontal,
  Globe,
  HelpCircle,
  Info,
  LifeBuoy,
  Link: LinkIcon,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Server,
  Settings,
  Shield,
  Star,
  Upload,
  User,
  Users,
  Wrench,
  Zap,
}

export const DEFAULT_MENU_ICON = 'Circle'

export function resolveMenuIcon(name: string | undefined): LucideIcon {
  return (name && MENU_ICONS[name]) || Circle
}

export function isKnownMenuIcon(name: string | undefined): boolean {
  return Boolean(name && MENU_ICONS[name])
}

/**
 * Picker options. `labelKey` is an i18n key, translated by the caller.
 *
 * Trimmed on purpose: thirty identical-looking line icons in a dropdown are
 * harder to choose from than sixteen representative ones. Anything removed
 * here can still be kept in an existing config — it just is not offered.
 */
export type MenuIconOption = {
  value: string
  labelKey: string
}

export const MENU_ICON_OPTIONS: MenuIconOption[] = [
  { value: 'LifeBuoy', labelKey: 'Support' },
  { value: 'BookOpen', labelKey: 'Documentation' },
  { value: 'MessageCircle', labelKey: 'Customer service' },
  { value: 'Activity', labelKey: 'Service status' },
  { value: 'HelpCircle', labelKey: 'Help' },
  { value: 'FileText', labelKey: 'Documents' },
  { value: 'Globe', labelKey: 'Website' },
  { value: 'ExternalLink', labelKey: 'External link' },
  { value: 'Mail', labelKey: 'Email' },
  { value: 'Users', labelKey: 'Team' },
  { value: 'Shield', labelKey: 'Security' },
  { value: 'Settings', labelKey: 'Settings' },
  { value: 'Wrench', labelKey: 'Tools' },
  { value: 'Star', labelKey: 'Favorites' },
  { value: 'Bell', labelKey: 'Notifications' },
  { value: 'Gift', labelKey: 'Rewards' },
]

/** Label key for an arbitrary stored icon name (falls back to "Other"). */
export function menuIconLabelKey(value: string | undefined): string {
  const found = MENU_ICON_OPTIONS.find((option) => option.value === value)
  return found ? found.labelKey : 'Other'
}
