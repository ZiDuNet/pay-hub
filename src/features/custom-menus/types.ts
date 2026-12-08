/**
 * Contract shared with pay-hub-api (`src/schema.ts`).
 *
 * Keep the two in sync: the server validates on write, but the client needs the
 * same shapes for rendering and for pre-flight feedback in the editor.
 */

export const MENU_TYPES = ['route', 'link', 'iframe', 'html'] as const
export type MenuType = (typeof MENU_TYPES)[number]

/**
 * Events the host may push into an embedded page.
 *
 * `session` pushes the access token (and re-pushes on rotation); `logout`
 * signals that the token is dead. Both are opt-in per menu.
 */
export const MENU_EVENTS = ['session', 'logout'] as const
export type MenuEvent = (typeof MENU_EVENTS)[number]

export const MENU_ROLES = ['guest', 'user', 'admin'] as const
export type MenuRole = (typeof MENU_ROLES)[number]

export type CustomMenuItem = {
  id: string
  title: string
  icon?: string
  type: MenuType
  url?: string
  /** Raw HTML document for `type: 'html'`; rendered through iframe srcdoc. */
  html?: string
  openInNewTab?: boolean
  minRole?: MenuRole
  enabled?: boolean
  shareSession?: boolean
  /** Events to deliver; when omitted it is derived from `shareSession`. */
  events?: MenuEvent[]
}

export type CustomMenuGroup = {
  id: string
  title: string
  order?: number
  menus: CustomMenuItem[]
}

export type SessionSharing = {
  enabled?: boolean
  origins?: string[]
}

export type CustomMenusConfig = {
  version?: number
  sessionSharing?: SessionSharing
  groups: CustomMenuGroup[]
}

export const EMPTY_CUSTOM_MENUS: CustomMenusConfig = {
  version: 1,
  groups: [],
}

/**
 * Only http(s) links are ever rendered. Anything else would turn a config typo
 * into a `javascript:` href with the user's session in scope.
 */
export function isSafeHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim())
}

export function isRoutePath(value: string): boolean {
  return value.trim().startsWith('/')
}

export function isFakaMarker(value: string | undefined): boolean {
  return (value ?? '').trim().toLowerCase().startsWith('faka:')
}

/** Visible groups for a given role, already ordered. */
export function visibleGroups(config: CustomMenusConfig | null): CustomMenuGroup[] {
  if (!config) return []

  return config.groups
    .filter((group) => group.menus.some((menu) => menu.enabled !== false))
    .sort((a, b) => (a.order ?? 100) - (b.order ?? 100))
}

/**
 * Effective event list for a menu.
 *
 * Legacy configs only carry `shareSession`; treat it as "session + logout" so
 * existing entries keep working after the switch to multi-select.
 */
export function resolveMenuEvents(menu: {
  shareSession?: boolean
  events?: MenuEvent[]
}): MenuEvent[] {
  if (menu.events) return menu.events
  return menu.shareSession ? ['session', 'logout'] : []
}
