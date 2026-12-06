import { EventEmitter } from 'events'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const permission = vi.hoisted(() => ({ handler: null }))
vi.mock('electron', () => ({
  session: {
    fromPartition: () => ({ setPermissionRequestHandler: (fn) => (permission.handler = fn) })
  }
}))

const { guardSiteViewer, isSiteViewerUrl, lockGuestPreferences } =
  await import('../../src/main/siteViewer')

const ORIGIN = 'https://arffornia.com'
const VIEWER = 'https://arffornia.com/progression/Steve?embed=launcher'

describe('isSiteViewerUrl', () => {
  it.each([
    [VIEWER, true],
    ['https://arffornia.com/progression', true],
    ['https://arffornia.com/progression/Steve/stats', false],
    ['https://arffornia.com/shop', false],
    ['http://arffornia.com/progression/Steve', false],
    ['https://staging.arffornia.com/progression/Steve', false],
    ['https://user:pw@arffornia.com/progression/Steve', false],
    ['https://arffornia.com.evil.example/progression/Steve', false],
    ['not a url', false]
  ])('%s -> %s', (url, expected) => {
    expect(isSiteViewerUrl(url, ORIGIN)).toBe(expected)
  })
})

describe('lockGuestPreferences', () => {
  it('strips the preload and forces isolation whatever the page asked', () => {
    const prefs = { preload: '/evil.js', nodeIntegration: true, contextIsolation: false }

    lockGuestPreferences(prefs, { partition: 'arffornia-site', src: VIEWER }, ORIGIN)

    expect(prefs).toMatchObject({
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      partition: 'arffornia-site'
    })
    expect(prefs.preload).toBeUndefined()
  })

  it.each([
    [{ partition: 'arffornia-site', src: 'https://example.com/' }],
    [{ partition: 'persist:other', src: VIEWER }]
  ])('refuses a webview on another page or session: %j', (params) => {
    expect(lockGuestPreferences({}, params, ORIGIN)).toBe(false)
  })
})

describe('guardSiteViewer', () => {
  let host, guest, openExternal
  beforeEach(() => {
    host = new EventEmitter()
    guest = new EventEmitter()
    guest.setWindowOpenHandler = (fn) => (guest.openHandler = fn)
    openExternal = vi.fn()
    guardSiteViewer(host, { origin: ORIGIN, openExternal, logger: { warn: vi.fn() } })
    host.emit('did-attach-webview', {}, guest)
  })

  it('blocks attaching a webview on another site', () => {
    const event = { preventDefault: vi.fn() }

    host.emit(
      'will-attach-webview',
      event,
      {},
      { partition: 'arffornia-site', src: 'https://x.y/' }
    )

    expect(event.preventDefault).toHaveBeenCalled()
  })

  it('keeps viewer navigation inside the webview', () => {
    const event = { preventDefault: vi.fn() }

    guest.emit('will-navigate', event, 'https://arffornia.com/progression/Alex')

    expect([event.preventDefault.mock.calls.length, openExternal.mock.calls.length]).toEqual([0, 0])
  })

  it('opens other links in the browser instead', () => {
    const event = { preventDefault: vi.fn() }

    guest.emit('will-navigate', event, 'https://discord.gg/arffornia')

    expect(event.preventDefault).toHaveBeenCalled()
    expect(openExternal).toHaveBeenCalledWith('https://discord.gg/arffornia')
  })

  it('never opens a new window', () => {
    expect(guest.openHandler({ url: 'https://arffornia.com/shop' })).toEqual({ action: 'deny' })
    expect(openExternal).toHaveBeenCalledWith('https://arffornia.com/shop')
  })

  it('denies every permission request of the site', () => {
    const done = vi.fn()

    permission.handler({}, 'media', done)

    expect(done).toHaveBeenCalledWith(false)
  })
})
