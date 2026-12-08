import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@/components/ui/empty'
import { ExternalLink } from 'lucide-react'

import { useEmbedStore } from './embed-store'
import { useCustomMenus } from './hooks'
import { resolveMenuEvents } from './types'

type EmbedPageProps = {
  menuId: string
}

/**
 * Route shell for one embedded menu.
 *
 * It renders no frame itself: it only marks which mounted frame should be
 * visible. The frames themselves live in `EmbedSurface` inside the layout, so
 * navigating away and back does not reload the page.
 */
export function EmbedPage(props: EmbedPageProps) {
  const { t } = useTranslation()
  const config = useCustomMenus()
  const activate = useEmbedStore((state) => state.activate)
  const deactivate = useEmbedStore((state) => state.deactivate)

  const menu = useMemo(() => {
    for (const group of config.groups) {
      const match = group.menus.find(
        (entry) =>
          entry.id === props.menuId &&
          (entry.type === 'iframe' || entry.type === 'html')
      )
      if (match) return match
    }
    return null
  }, [config.groups, props.menuId])

  useEffect(() => {
    if (!menu) return
    activate(menu.id, {
      title: menu.title,
      shareSession: menu.shareSession === true,
      events: resolveMenuEvents(menu),
      ...(menu.type === 'html' ? { html: menu.html } : { url: menu.url }),
    })
    return () => deactivate()
  }, [menu, activate, deactivate])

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

  // The frame covers the content area; this is just the slot it sits in.
  return <div className='h-full' aria-label={menu.title} />
}
