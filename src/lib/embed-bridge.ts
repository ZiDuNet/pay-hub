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
