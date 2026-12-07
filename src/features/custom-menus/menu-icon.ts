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
import * as SiIcons from 'react-icons/si'

export type MenuIconComponent = React.ComponentType<{ className?: string }>

/**
 * Curated lucide icons, kept because they render everywhere and are already in
 * the bundle.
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

/**
 * Resolve an operator-typed icon name.
 *
 * Accepts both plain lucide names (`BookOpen`) and react-icons Simple Icons
 * entry names (`SiAlipay`, or bare `alipay` which is normalised). Unknown names
 * degrade to `Circle` instead of breaking the sidebar.
 */
export function resolveMenuIcon(name: string | undefined): MenuIconComponent {
  const trimmed = (name ?? '').trim()
  if (!trimmed) return Circle

  const lucide = LUCIDE_ICONS[trimmed]
  if (lucide) return lucide

  const siKey = trimmed.startsWith('Si')
    ? trimmed
    : `Si${trimmed.charAt(0).toUpperCase()}${trimmed.slice(1)}`

  const registry = SiIcons as unknown as Record<string, MenuIconComponent>
  if (Object.prototype.hasOwnProperty.call(registry, siKey)) {
    return registry[siKey] ?? Circle
  }

  return Circle
}

/** Suggestions shown next to the icon input; the field itself is free text. */
export const MENU_ICON_SUGGESTIONS = [
  'BookOpen',
  'LifeBuoy',
  'MessageCircle',
  'Activity',
  'HelpCircle',
  'FileText',
  'Globe',
  'ExternalLink',
  'Mail',
  'Users',
  'Shield',
  'Settings',
  'Wrench',
  'Star',
  'Bell',
  'Gift',
  'SiAlipay',
  'SiWechat',
  'SiGithub',
  'SiDiscord',
]