import { create } from 'zustand'

import type { MenuEvent } from './types'

export type EmbedMeta = {
  title: string
  /** Mirrors the menu flag; only these frames receive session payloads. */
  shareSession?: boolean
  /** Events this frame opted into; empty means it receives nothing. */
  events?: MenuEvent[]
  /** Set for `type: 'iframe'`. */
  url?: string
  /** Set for `type: 'html'`; rendered as srcdoc so no network request is made. */
  html?: string
}

type EmbedStore = {
  /** Menu id currently on screen, or null when no embed route is active. */
  activeId: string | null
  /**
   * Every embedded page that has been opened in this session. Frames stay
   * mounted while other routes render, so returning to a menu keeps its scroll
   * position, form state and in-page navigation instead of reloading.
   */
  mounted: Record<string, EmbedMeta>
  activate: (id: string, meta: EmbedMeta) => void
  deactivate: () => void
}

export const useEmbedStore = create<EmbedStore>((set) => ({
  activeId: null,
  mounted: {},
  activate: (id, meta) =>
    set((state) => ({
      activeId: id,
      mounted: { ...state.mounted, [id]: meta },
    })),
  deactivate: () => set({ activeId: null }),
}))
