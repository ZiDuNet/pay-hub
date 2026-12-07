/**
 * Sandbox and Permissions Policy for operator-configured embedded pages.
 *
 * The URL comes from admin configuration and is origin-checked at runtime, never
 * user input, so the same privileges that let a third-party checkout run are
 * acceptable here. Anything that could act without user interaction
 * (`allow-top-navigation`, `allow-downloads-without-user-activation`,
 * `clipboard-read`) stays off.
 */
export const EMBED_SANDBOX = [
  'allow-downloads',
  'allow-forms',
  'allow-modals',
  'allow-popups',
  'allow-popups-to-escape-sandbox',
  'allow-presentation',
  'allow-same-origin',
  'allow-scripts',
  'allow-top-navigation-by-user-activation',
].join(' ')

export const EMBED_ALLOW = [
  'autoplay',
  'fullscreen',
  'encrypted-media',
  'picture-in-picture',
  'clipboard-write',
  'camera',
  'microphone',
  'geolocation',
  'display-capture',
].join('; ')

/** Payload broadcast to trusted embedded pages. */
export type SessionMessage = {
  type: 'newapi:session'
  version: 1
  user: { id: number; username: string; role: number }
  accessToken: string
}

/**
 * Sandbox for operator-authored inline HTML.
 *
 * Deliberately excludes `allow-same-origin`: with `allow-scripts` present, that
 * combination would let the snippet read this app's localStorage and cookies,
 * which is a full account takeover for anyone who can edit the menu. Without
 * it the document runs in an opaque origin, so `localStorage` access throws —
 * an accepted trade for keeping admin-authored code contained.
 */
export const HTML_SANDBOX = [
  'allow-downloads',
  'allow-forms',
  'allow-modals',
  'allow-popups',
  'allow-scripts',
].join(' ')
