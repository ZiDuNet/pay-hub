import * as LucideIcons from 'lucide-react'

export type MenuIconComponent = React.ComponentType<{ className?: string }>

/**
 * Whole lucide catalogue, resolved by name at render time.
 *
 * The barrel is imported wholesale because operator input is free text — no
 * bundler can tree-shake a runtime lookup. That is the trade for "type any icon
 * name and it renders": roughly 1.5 MB in the main chunk. Fine for an admin
 * console; revisit if first paint becomes a concern.
 */
const REGISTRY = LucideIcons as unknown as Record<string, MenuIconComponent>

const FALLBACK: MenuIconComponent = LucideIcons.Circle

export const DEFAULT_MENU_ICON = 'Circle'

/**
 * Resolve an operator-typed icon name (`BookOpen`, `Landmark`, …).
 *
 * Unknown or malformed names degrade to `Circle` instead of breaking the
 * sidebar, so a typo never blanks the whole navigation.
 */
export function resolveMenuIcon(name: string | undefined): MenuIconComponent {
  const trimmed = (name ?? '').trim()
  if (!trimmed) return FALLBACK

  // Normalise casing so `landmark`, `Landmark`, and `LANDMARK` all resolve.
  const candidates = [
    trimmed,
    trimmed.charAt(0).toUpperCase() + trimmed.slice(1),
  ]

  for (const candidate of candidates) {
    const icon = REGISTRY[candidate]
    // Lucide icons are `forwardRef` objects, not plain functions.
    if (
      typeof icon === 'function' ||
      (typeof icon === 'object' && icon !== null)
    ) {
      return icon as MenuIconComponent
    }
  }

  return FALLBACK
}

export function isKnownMenuIcon(name: string | undefined): boolean {
  const trimmed = (name ?? '').trim()
  return Boolean(trimmed && typeof REGISTRY[trimmed] === 'function')
}