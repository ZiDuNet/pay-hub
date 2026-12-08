import { afterEach, describe, expect, it, vi } from 'vitest'

import { broadcastEmbedLogout, broadcastEmbedTheme } from '../embed-bridge'

type FakeFrame = {
  getAttribute: (name: string) => string | null
  src: string
  dataset: Record<string, string>
  contentWindow: { postMessage: ReturnType<typeof vi.fn> } | null
}

function makeFrame(
  src: string | null,
  events = 'session,logout',
  withWindow = true
): FakeFrame {
  return {
    getAttribute: (name: string) => {
      if (name === 'src') return src
      if (name === 'data-share-events') return events
      return null
    },
    src: src ?? '',
    dataset: {},
    contentWindow: withWindow ? { postMessage: vi.fn() } : null,
  }
}

function stubFrames(frames: FakeFrame[]): void {
  vi.spyOn(document, 'querySelectorAll').mockReturnValue({
    forEach: (callback: (frame: FakeFrame) => void) => frames.forEach(callback),
  } as unknown as NodeListOf<Element>)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('broadcastEmbedLogout', () => {
  it('posts the logout event to each frame', () => {
    const frame = makeFrame('https://tools.example.com/page')
    stubFrames([frame])

    broadcastEmbedLogout()

    expect(frame.contentWindow?.postMessage).toHaveBeenCalledWith(
      { type: 'newapi:logout' },
      'https://tools.example.com'
    )
  })

  it('addresses external frames by their own origin, never "*"', () => {
    const frame = makeFrame('https://canvas.example.com:8443/app')
    stubFrames([frame])

    broadcastEmbedLogout()

    const [, targetOrigin] = frame.contentWindow!.postMessage.mock.calls[0]
    expect(targetOrigin).toBe('https://canvas.example.com:8443')
    expect(targetOrigin).not.toBe('*')
  })

  it('uses the host origin for srcdoc frames that have no src', () => {
    const frame = makeFrame(null)
    stubFrames([frame])

    broadcastEmbedLogout()

    const [, targetOrigin] = frame.contentWindow!.postMessage.mock.calls[0]
    expect(targetOrigin).toBe(window.location.origin)
  })

  it('resolves relative src against the host origin', () => {
    const frame = makeFrame('/canvas/')
    stubFrames([frame])

    broadcastEmbedLogout()

    const [, targetOrigin] = frame.contentWindow!.postMessage.mock.calls[0]
    expect(targetOrigin).toBe(window.location.origin)
  })

  it('skips frames whose contentWindow is gone', () => {
    const frame = makeFrame('https://tools.example.com', 'logout', false)
    stubFrames([frame])

    expect(() => broadcastEmbedLogout()).not.toThrow()
  })

  it('does not notify frames that did not opt into logout', () => {
    const frame = makeFrame('https://tools.example.com', 'session')
    stubFrames([frame])

    broadcastEmbedLogout()

    expect(frame.contentWindow?.postMessage).not.toHaveBeenCalled()
  })

  it('handles an unparseable src by falling back to the host origin', () => {
    const frame = makeFrame('http://[invalid')
    stubFrames([frame])

    broadcastEmbedLogout()

    const [, targetOrigin] = frame.contentWindow!.postMessage.mock.calls[0]
    expect(targetOrigin).toBe(window.location.origin)
  })
})
describe('broadcastEmbedTheme', () => {
  it('posts the resolved mode to each frame', () => {
    const frame = makeFrame('https://tools.example.com/page')
    stubFrames([frame])

    broadcastEmbedTheme('dark')

    expect(frame.contentWindow?.postMessage).toHaveBeenCalledWith(
      { type: 'newapi:theme', mode: 'dark' },
      'https://tools.example.com'
    )
  })

  it('notifies frames regardless of their event opt-in', () => {
    const frame = makeFrame('https://tools.example.com', '')
    stubFrames([frame])

    broadcastEmbedTheme('light')

    expect(frame.contentWindow?.postMessage).toHaveBeenCalledTimes(1)
  })

  it('prefers the peer origin recorded during the handshake', () => {
    const frame = makeFrame('/image')
    frame.dataset.peerOrigin = 'https://huabu.leefun.top'
    stubFrames([frame])

    broadcastEmbedTheme('dark')

    const [, targetOrigin] = frame.contentWindow!.postMessage.mock.calls[0]
    expect(targetOrigin).toBe('https://huabu.leefun.top')
  })

  it('never addresses frames with "*"', () => {
    const frame = makeFrame('https://canvas.example.com')
    stubFrames([frame])

    broadcastEmbedTheme('dark')

    const [, targetOrigin] = frame.contentWindow!.postMessage.mock.calls[0]
    expect(targetOrigin).toBe('https://canvas.example.com')
  })
})
