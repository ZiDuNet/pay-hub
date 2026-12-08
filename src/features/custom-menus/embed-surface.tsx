import { ExternalLink } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { useTheme } from '@/context/theme-provider'
import { useAuthStore } from '@/stores/auth-store'

import {
  EMBED_ALLOW,
  EMBED_SANDBOX,
  HTML_SANDBOX,
  type SessionMessage,
} from './embed-permissions'
import { broadcastEmbedTheme } from '@/lib/embed-bridge'
import { useEmbedStore } from './embed-store'

/**
 * Renders every embedded page opened in this session and shows only the active
 * one.
 *
 * Living in the layout rather than the route is what keeps frames alive: a
 * route change flips `display`, it does not unmount the iframe, so in-page
 * navigation, scroll position and unsaved form state survive a trip to another
 * menu and back.
 */
export function EmbedSurface() {
  const { t } = useTranslation()
  const activeId = useEmbedStore((state) => state.activeId)
  const mounted = useEmbedStore((state) => state.mounted)
  const accessToken = useAuthStore((state) => state.auth.accessToken)
  const user = useAuthStore((state) => state.auth.user)
  const { resolvedTheme } = useTheme()
  const frames = useRef<Record<string, HTMLIFrameElement | null>>({})

  const active = activeId ? mounted[activeId] : null

  useEffect(() => {
    if (!active || !activeId) return
    const frame = frames.current[activeId]
    if (!frame) return

    // Inline HTML runs in an opaque origin; there is no peer to share a
    // session with, and no origin to verify messages against.
    if (!active.url) return

    let origin: string
    try {
      origin = new URL(active.url).origin
    } catch {
      return
    }

    // The page must ask before it gets anything: the parent never volunteers a
    // session to a frame that has not announced itself.
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin) return
      if ((event.data as { type?: string } | null)?.type !== 'newapi:ready') {
        return
      }
      if (!accessToken || !user) return

      const payload: SessionMessage = {
        type: 'newapi:session',
        version: 1,
        user: { id: user.id, username: user.username, role: user.role },
        accessToken,
      }
      // Single target origin, never '*'.
      frame.contentWindow?.postMessage(payload, origin)
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [activeId, active, accessToken, user])

  // 主题切换时同步给所有内嵌页面
  useEffect(() => {
    broadcastEmbedTheme(resolvedTheme)
  }, [resolvedTheme])

  /**
   * Re-push the session whenever the access token rotates.
   *
   * The ready-handshake only covers first mount; a token refreshed 15 minutes
   * later would otherwise leave every embedded page holding a dead credential
   * and failing with 401 until the user happens to reopen the menu.
   */
  useEffect(() => {
    if (!accessToken || !user) return

    const payload: SessionMessage = {
      type: 'newapi:session',
      version: 1,
      user: { id: user.id, username: user.username, role: user.role },
      accessToken,
    }

    for (const [id, meta] of Object.entries(mounted)) {
      if (!meta.events?.includes('session') || !meta.url) continue

      const frame = frames.current[id]
      if (!frame) continue

      let origin: string
      try {
        origin = new URL(meta.url).origin
      } catch {
        continue
      }

      frame.contentWindow?.postMessage(payload, origin)
    }
  }, [accessToken, user, mounted])

  // Keep the container mounted whenever any frame exists: returning null here
  // would unmount every iframe and lose their state on the way to another page.
  if (Object.keys(mounted).length === 0) return null

  return (
    <div
      className='bg-background absolute inset-0 z-30 p-1.5 sm:p-2'
      style={{ display: activeId ? 'block' : 'none' }}
    >
      {Object.entries(mounted).map(([id, meta]) => (
        <iframe
          key={id}
          ref={(element) => {
            frames.current[id] = element
          }}
          {...(meta.html !== undefined
            ? { srcDoc: meta.html }
            : { src: meta.url })}
          sandbox={meta.html !== undefined ? HTML_SANDBOX : EMBED_SANDBOX}
          allow={EMBED_ALLOW}
          title={meta.title}
          data-share-events={(meta.events ?? []).join(',')}
          className='h-full w-full overflow-hidden rounded-xl border-0'
          style={{ display: id === activeId ? 'block' : 'none' }}
          referrerPolicy='no-referrer-when-downgrade'
          onLoad={(event) => {
            // 新加载的 frame 收不到之前的广播，这里补一次。
            // srcdoc 同源，直接继承宿主样式，不发。
            if (meta.html !== undefined) return

            const targetOrigin = new URL(
              meta.url ?? '/',
              window.location.origin
            ).origin

            event.currentTarget.contentWindow?.postMessage(
              { type: 'newapi:theme', mode: resolvedTheme },
              targetOrigin
            )
          }}
        />
      ))}

      {/* Floating action, kept inside the frame so it does not consume layout
          space in the page header. */}
      {active?.url ? (
        <a
          href={active.url}
          target='_blank'
          rel='noopener noreferrer'
          className='bg-background/85 hover:bg-background border-border text-muted-foreground hover:text-foreground focus-visible:ring-ring absolute top-4 right-4 z-10 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-sm backdrop-blur transition-colors focus-visible:ring-2 focus-visible:outline-none'
        >
          {t('Open in a new window')}
          <ExternalLink className='size-3.5' aria-hidden='true' />
        </a>
      ) : null}
    </div>
  )
}
