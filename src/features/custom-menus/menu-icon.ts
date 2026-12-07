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
} from 'lucide-react'

export type MenuIconComponent = React.ComponentType<{ className?: string }>

/**
 * Curated lucide icons — the only icon source for operator-defined menus.
 *
 * `lucide-react` is already in the bundle, so this list costs nothing extra.
 * Unknown names degrade to `Circle` instead of breaking the sidebar.
 */
const LUCIDE_ICONS: Record<string, MenuIconComponent> = {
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

export function resolveMenuIcon(name: string | undefined): MenuIconComponent {
  return (name && LUCIDE_ICONS[name]) || Circle
}

export function isKnownMenuIcon(name: string | undefined): boolean {
  return Boolean(name && LUCIDE_ICONS[name])
}

export type MenuIconOption = {
  value: string
  labelKey: string
}

/** Picker options. `labelKey` is an i18n key, translated by the caller. */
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