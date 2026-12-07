import {
  Activity,
  AlertCircle,
  BarChart,
  Bell,
  Bookmark,
  BookOpen,
  Bug,
  Building,
  Calendar,
  CheckCircle,
  Circle,
  Clock,
  Cloud,
  Code,
  Coins,
  Compass,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Folder,
  Gift,
  GitCommitHorizontal,
  Globe,
  Heart,
  HelpCircle,
  Home,
  Image,
  Info,
  Key,
  Landmark,
  LifeBuoy,
  Link as LinkIcon,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Music,
  Package,
  Phone,
  PieChart,
  Rocket,
  Server,
  Settings,
  Share,
  Shield,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Terminal,
  TrendingUp,
  Truck,
  Upload,
  User,
  Users,
  Video,
  Wallet,
  Wrench,
  Zap,
  XCircle,
} from 'lucide-react'

export type MenuIconComponent = React.ComponentType<{ className?: string }>

/**
 * Curated lucide icons for operator-defined menus.
 *
 * Explicit imports keep the bundle at ~60 KB instead of the whole barrel
 * (~1.5 MB). Unknown names degrade to `Circle`, so a typo never blanks the
 * sidebar.
 */
const LUCIDE_ICONS: Record<string, MenuIconComponent> = {
  Activity,
  AlertCircle,
  BarChart,
  Bell,
  Bookmark,
  BookOpen,
  Bug,
  Building,
  Calendar,
  CheckCircle,
  Circle,
  Clock,
  Cloud,
  Code,
  Coins,
  Compass,
  CreditCard,
  Database,
  Download,
  ExternalLink,
  FileText,
  Flame,
  Folder,
  Gift,
  GitCommitHorizontal,
  Globe,
  Heart,
  HelpCircle,
  Home,
  Image,
  Info,
  Key,
  Landmark,
  LifeBuoy,
  Link: LinkIcon,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Music,
  Package,
  Phone,
  PieChart,
  Rocket,
  Server,
  Settings,
  Share,
  Shield,
  ShoppingCart,
  Sparkles,
  Star,
  Store,
  Terminal,
  TrendingUp,
  Truck,
  Upload,
  User,
  Users,
  Video,
  Wallet,
  Wrench,
  Zap,
  XCircle,
}

export const DEFAULT_MENU_ICON = 'Circle'

export const MENU_ICON_OPTIONS = Object.keys(LUCIDE_ICONS)

export function resolveMenuIcon(name: string | undefined): MenuIconComponent {
  const trimmed = (name ?? '').trim()
  if (!trimmed) return Circle

  // `landmark` and `Landmark` must resolve identically: operator input is free
  // text and case-only typos would otherwise blank the icon.
  const capitalised = trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
  return LUCIDE_ICONS[trimmed] ?? LUCIDE_ICONS[capitalised] ?? Circle
}

export function isKnownMenuIcon(name: string | undefined): boolean {
  return Boolean(name && LUCIDE_ICONS[name.trim()])
}
