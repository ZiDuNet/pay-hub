/**
 * Bridge for telling embedded pages that the user signed out.
 *
 * Embedded frames hold an access token handed to them at mount time; without
 * this signal they keep polling with a dead credential until they hit a 401.
 */

type LogoutMessage = { type: 'newapi:logout' }

/**
 * Broadcast the logout event to every mounted frame.
 *
 * Each frame is addressed with **its own** origin:
 *
 * - `srcdoc` frames (inline HTML) match the host origin.
 * - External frames use the origin parsed from `src`; a relative `src` resolves
 *   against the host, which is what same-origin embedding expects.
 *
 * Never `'*'`: that would hand the "user signed out" signal to whichever
 * document happens to occupy a frame, including one we do not control.
 */
export function broadcastEmbedLogout(): void {
  if (typeof document === 'undefined') return

  const message: LogoutMessage = { type: 'newapi:logout' }

  document.querySelectorAll('iframe').forEach((frame) => {
    // Only frames that opted into the logout event get told about it.
    const optedIn = (frame.getAttribute('data-share-events') ?? '')
      .split(',')
      .includes('logout')
    if (!optedIn) return

    let targetOrigin = window.location.origin
    const src = frame.getAttribute('src')

    if (src) {
      try {
        targetOrigin = new URL(src, window.location.origin).origin
      } catch {
        // Unparseable src: fall back to the host origin rather than '*'.
      }
    }

    frame.contentWindow?.postMessage(message, targetOrigin)
  })
}

type ThemeMessage = { type: 'newapi:theme'; mode: 'light' | 'dark' }

/**
 * Tell every embedded frame which colour mode the host is using.
 *
 * Frames keep their own theme store, so an iframe opened from a dark host would
 * otherwise stay light. Only the mode is shared — each frame keeps its own
 * palette.
 */
export function broadcastEmbedTheme(mode: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return

  const message: ThemeMessage = { type: 'newapi:theme', mode }

  document.querySelectorAll('iframe').forEach((frame) => {
    // Preferred: the origin the frame actually announced during the handshake.
    // This is the only value that survives a redirect (e.g. /image → another
    // domain), where neither the configured URL nor frame.src is accurate.
    let targetOrigin = frame.dataset.peerOrigin

    if (!targetOrigin) {
      // `frame.src` is the browser-resolved absolute URL; getAttribute('src')
      // returns the raw attribute, which may be a relative path.
      const src = frame.src || frame.getAttribute('src')
      if (!src) return

      try {
        targetOrigin = new URL(src, window.location.origin).origin
      } catch {
        return
      }
    }

    frame.contentWindow?.postMessage(message, targetOrigin)
  })
}
