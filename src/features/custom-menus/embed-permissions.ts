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
  'allow-orientation-lock',
  'allow-pointer-lock',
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
  'screen-wake-lock',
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
 * Same-origin by operator request: `allow-same-origin` makes the snippet run
 * with this app's origin, so its scripts can read localStorage, cookies and
 * call same-origin APIs. Only administrator-editable menu configuration can
 * inject here — treat this permission as equivalent to handing that person a
 * session.
 */
export const HTML_SANDBOX = [
  'allow-downloads',
  'allow-forms',
  'allow-modals',
  'allow-orientation-lock',
  'allow-pointer-lock',
  'allow-popups',
  'allow-same-origin',
  'allow-scripts',
].join(' ')
