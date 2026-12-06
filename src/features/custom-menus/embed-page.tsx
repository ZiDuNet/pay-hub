import { ExternalLink } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import { Button } from '@/components/ui/button'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { useAuthStore } from '@/stores/auth-store'

import { useCustomMenus } from './hooks'

// The embedded page needs allow-scripts (its own JS) and allow-same-origin
// (its own cookies). That pairing is sandbox-escapable, which is acceptable
// only because the URL is admin-configured and origin-checked at runtime.
/* oxlint-disable react/iframe-missing-sandbox */

type EmbedPageProps = {
  menuId: string
}

/** Payload broadcast to trusted embedded pages. */
type SessionMessage = {
  type: 'newapi:session'
  version: 1
  user: { id: number; username: string; role: number }
  accessToken: string
}

/**
 * Renders one operator-configured `iframe` menu entry.
 *
 * Session sharing is opt-in per entry and additionally constrained by the
 * global `sessionSharing.origins` allowlist, so a mistyped configuration cannot
 * hand a user's token to an arbitrary host.
 */
export function EmbedPage(props: EmbedPageProps) {
  const { t } = useTranslation()
  const config = useCustomMenus()
  const accessToken = useAuthStore((state) => state.auth.accessToken)
  const user = useAuthStore((state) => state.auth.user)
  const iframeRef = useRef<HTMLIFrameElement>(null)

  const menu = useMemo(() => {
    for (const group of config.groups) {
      const match = group.menus.find(
        (entry) => entry.id === props.menuId && entry.type === 'iframe'
      )
      if (match) return match
    }
    return null
  }, [config.groups, props.menuId])

  const origin = useMemo(() => {
    if (!menu) return null
    try {
      return new URL(menu.url).origin
    } catch {
      return null
    }
  }, [menu])

  const canShareSession = Boolean(
    menu?.shareSession &&
      accessToken &&
      user &&
      origin &&
      config.sessionSharing?.enabled &&
      (config.sessionSharing.origins ?? []).includes(origin)
  )

  useEffect(() => {
    if (!canShareSession || !origin || !accessToken || !user) return
    const frame = iframeRef.current
    if (!frame) return

    const send = () => {
      const payload: SessionMessage = {
        type: 'newapi:session',
        version: 1,
        user: { id: user.id, username: user.username, role: user.role },
        accessToken,
      }
      // Target a single origin: never '*' — that would leak the token to
      // whichever document currently occupies the frame.
      frame.contentWindow?.postMessage(payload, origin)
    }

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin) return
      if ((event.data as { type?: string } | null)?.type === 'newapi:ready') {
        send()
      }
    }

    window.addEventListener('message', onMessage)
    // The embedded page may finish loading before this effect runs.
    send()

    return () => window.removeEventListener('message', onMessage)
  }, [canShareSession, origin, accessToken, user])

  if (!menu) {
    return (
      <SectionPageLayout>
        <SectionPageLayout.Title>{t('Embedded page')}</SectionPageLayout.Title>
        <SectionPageLayout.Content>
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant='icon'>
                <ExternalLink />
              </EmptyMedia>
              <EmptyTitle>{t('Menu entry not found')}</EmptyTitle>
              <EmptyDescription>
                {t(
                  'This menu entry is missing from the configuration or is not an embedded page.'
                )}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </SectionPageLayout.Content>
      </SectionPageLayout>
    )
  }

  return (
    <SectionPageLayout fixedContent>
      <SectionPageLayout.Title>{menu.title}</SectionPageLayout.Title>
      <SectionPageLayout.Actions>
        <Button variant='outline' size='sm' render={<a href={menu.url} target='_blank' rel='noopener noreferrer' />}>
          <ExternalLink className='h-4 w-4' />
          {t('Open in a new window')}
        </Button>
      </SectionPageLayout.Actions>
      <SectionPageLayout.Content>
        {/* Embedded pages need their own scripts; trusted ones also need their
            own cookies, hence allow-same-origin. The URL is admin-configured
            and origin-checked above, never user input. */}
        <iframe
          ref={iframeRef}
          src={menu.url}
          title={menu.title}
          className='bg-background h-full min-h-[70vh] w-full rounded-xl border'
          sandbox='allow-downloads allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-presentation allow-same-origin allow-scripts allow-top-navigation-by-user-activation'
          allow='autoplay; fullscreen; encrypted-media; picture-in-picture; clipboard-write; camera; microphone; geolocation; display-capture'
          referrerPolicy='no-referrer-when-downgrade'
        />
      </SectionPageLayout.Content>
    </SectionPageLayout>
  )
}
