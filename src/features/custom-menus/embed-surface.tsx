import { ExternalLink, Maximize2, Minimize2, RotateCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { useTheme } from '@/context/theme-provider'
import { broadcastEmbedTheme } from '@/lib/embed-bridge'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/stores/auth-store'

import {
  EMBED_ALLOW,
  EMBED_SANDBOX,
  HTML_SANDBOX,
  type SessionMessage,
} from './embed-permissions'
import { useEmbedStore } from './embed-store'
import { useCustomMenus } from './hooks'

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
  const config = useCustomMenus()
  // Stable identity: a fresh array each render would re-run the handshake effect.
  const allowedOrigins = useMemo(
    () => config.sessionSharing?.origins ?? [],
    [config.sessionSharing]
  )

  useEffect(() => {
    if (!active || !activeId) return
    const frame = frames.current[activeId]
    if (!frame) return

    // Inline HTML runs in an opaque origin; there is no peer to share a
    // session with, and no origin to verify messages against.
    if (!active.url) return

    // The page must ask before it gets anything: the parent never volunteers a
    // session to a frame that has not announced itself.
    const onMessage = (event: MessageEvent) => {
      if ((event.data as { type?: string } | null)?.type !== 'newapi:ready') {
        return
      }

      // Trust the announced origin only if it is on the allow-list. Deriving
      // the origin from the configured URL breaks whenever the frame is
      // redirected to another host — the message would be rejected and the
      // embedded page would silently never receive anything.
      if (!allowedOrigins.includes(event.origin)) return

      // Remember it: theme broadcasts reuse this instead of re-deriving.
      frame.dataset.peerOrigin = event.origin

      if (!accessToken || !user) return

      const payload: SessionMessage = {
        type: 'newapi:session',
        version: 1,
        user: { id: user.id, username: user.username, role: user.role },
        accessToken,
      }
      // Single target origin, never '*'.
      frame.contentWindow?.postMessage(payload, event.origin)
    }

    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [activeId, active, accessToken, user, allowedOrigins])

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

      // Same rule as the handshake: the announced origin wins, because the
      // configured URL is wrong whenever the frame was redirected.
      let origin = frame.dataset.peerOrigin
      if (!origin) {
        try {
          origin = new URL(meta.url).origin
        } catch {
          continue
        }
      }

      frame.contentWindow?.postMessage(payload, origin)
    }
  }, [accessToken, user, mounted])

  // Keep the container mounted whenever any frame exists: returning null here
  // would unmount every iframe and lose their state on the way to another page.
  const containerRef = useRef<HTMLDivElement>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const toggleFullscreen = () => {
    const element = containerRef.current
    if (!element) return

    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined)
      return
    }

    // Rejection (no user gesture, policy) is silent: the button just does nothing.
    void element.requestFullscreen().catch(() => undefined)
  }

  const [pillPos, setPillPos] = useState<{ x: number; y: number } | null>(null)
  const pillDrag = useRef<{
    dx: number
    dy: number
    moved: boolean
  } | null>(null)

  const onPillPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    // Clicking a button must stay a click: capturing the pointer on the pill
    // would retarget the subsequent click to the container and swallow it.
    if ((event.target as HTMLElement).closest('button, a')) return

    const rect = event.currentTarget.getBoundingClientRect()
    pillDrag.current = {
      dx: event.clientX - rect.left,
      dy: event.clientY - rect.top,
      moved: false,
    }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const onPillPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = pillDrag.current
    const parent = event.currentTarget.parentElement
    if (!drag || !parent) return

    const bounds = parent.getBoundingClientRect()
    const nextX = event.clientX - bounds.left - drag.dx
    const nextY = event.clientY - bounds.top - drag.dy

    if (
      Math.abs(nextX - (pillPos?.x ?? Number.NaN)) > 3 ||
      Math.abs(nextY - (pillPos?.y ?? Number.NaN)) > 3
    ) {
      drag.moved = true
    }

    // Keep the pill inside the frame area.
    const maxX = bounds.width - event.currentTarget.offsetWidth
    const maxY = bounds.height - event.currentTarget.offsetHeight

    setPillPos({
      x: Math.min(Math.max(0, nextX), Math.max(0, maxX)),
      y: Math.min(Math.max(0, nextY), Math.max(0, maxY)),
    })
  }

  const onPillPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    pillDrag.current = null
    event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const reloadActiveFrame = () => {
    if (!activeId) return
    const frame = frames.current[activeId]
    const meta = mounted[activeId]
    if (!frame || !meta) return

    if (meta.html !== undefined) {
      // Re-assigning srcdoc is the only way to reload an inline document.
      frame.srcdoc = meta.html
      return
    }

    try {
      frame.contentWindow?.location.reload()
    } catch {
      // Cross-origin frame: `location` is not readable, so reload() throws a
      // SecurityError. Re-assigning src is the only lever we have.
      frame.src = meta.url ?? frame.src
    }
  }

  if (Object.keys(mounted).length === 0) return null

  return (
    <div
      ref={containerRef}
      className={cn(
        'bg-background z-30',
        isFullscreen ? 'fixed inset-0' : 'absolute inset-0'
      )}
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

            const element = event.currentTarget
            const src = element.src || meta.url
            if (!src) return

            let targetOrigin: string
            try {
              targetOrigin = new URL(src, window.location.origin).origin
            } catch {
              return
            }

            element.contentWindow?.postMessage(
              { type: 'newapi:theme', mode: resolvedTheme },
              targetOrigin
            )
          }}
        />
      ))}

      {/* Floating controls: a single pill with icon-only actions, so the
          embedded page keeps the full viewport. */}
      {active ? (
        <div
          className={cn(
            'bg-background/85 border-border absolute z-10 flex touch-none items-center gap-0.5 rounded-full border p-1 shadow-sm backdrop-blur select-none',
            pillPos ? 'cursor-grabbing' : 'top-4 right-4 cursor-grab'
          )}
          style={pillPos ? { left: pillPos.x, top: pillPos.y } : undefined}
          onPointerDown={onPillPointerDown}
          onPointerMove={onPillPointerMove}
          onPointerUp={onPillPointerUp}
          onPointerCancel={onPillPointerUp}
        >
          <Button
            variant='ghost'
            size='icon'
            className='size-7 rounded-full'
            aria-label={isFullscreen ? t('Exit fullscreen') : t('Enter fullscreen')}
            title={isFullscreen ? t('Exit fullscreen') : t('Enter fullscreen')}
            onClick={toggleFullscreen}
          >
            {isFullscreen ? (
              <Minimize2 className='size-3.5' aria-hidden='true' />
            ) : (
              <Maximize2 className='size-3.5' aria-hidden='true' />
            )}
          </Button>
          <Button
            variant='ghost'
            size='icon'
            className='size-7 rounded-full'
            aria-label={t('Reload')}
            title={t('Reload')}
            onClick={() => {
              if (pillDrag.current?.moved) return
              reloadActiveFrame()
            }}
          >
            <RotateCw className='size-3.5' aria-hidden='true' />
          </Button>
          {active.url ? (
            <Button
              variant='ghost'
              size='icon'
              className='size-7 rounded-full'
              aria-label={t('Open in a new window')}
              title={t('Open in a new window')}
              render={
                <a
                  href={active.url}
                  target='_blank'
                  rel='noopener noreferrer'
                />
              }
            >
              <ExternalLink className='size-3.5' aria-hidden='true' />
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
