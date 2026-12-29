import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ saved: '', handlers: {}, stored: [] }))
vi.mock('../../src/main/index.js', () => ({ logger: { warn: vi.fn(), error: vi.fn() } }))
vi.mock('../../src/main/ipc', () => ({ handle: (name, fn) => (m.handlers[name] = fn) }))
vi.mock('../../src/main/ipcHandlers/nexusSaverHandler', () => ({
  saver: { load: async () => m.saved, save: async (...args) => m.stored.push(args) }
}))

const { followWindowSize, interfaceSizeShortcuts, interfaceZoom, registerInterfaceSizeHandlers } =
  await import('../../src/main/interfaceSize')

function fakeWindow(width, height) {
  let zoom = 1
  const listeners = {}
  return {
    isDestroyed: () => false,
    getContentSize: () => [width, height],
    on: (name, fn) => (listeners[name] = fn),
    resizeTo(w, h) {
      ;[width, height] = [w, h]
      listeners.resize()
    },
    webContents: {
      on: vi.fn(),
      send: vi.fn(),
      getZoomFactor: () => zoom,
      setZoomFactor: (value) => (zoom = value)
    }
  }
}

beforeEach(() => {
  m.saved = ''
  m.stored.length = 0
})

describe('interface zoom', () => {
  it.each([
    [1100, 720, 100, 1],
    [1280, 720, 100, 1],
    [1920, 1080, 100, 1.35],
    [2560, 1440, 100, 1.7],
    [3840, 2160, 100, 2],
    [1920, 1080, 80, 1.1],
    [900, 600, 100, 1]
  ])('gives a %ix%i window at %i %% a zoom of %f', (width, height, size, zoom) => {
    expect(interfaceZoom({ width, height }, size)).toBe(zoom)
  })

  it('never makes the page smaller than its layout needs', () => {
    const zoom = interfaceZoom({ width: 900, height: 600 }, 150)

    expect(900 / zoom).toBeGreaterThanOrEqual(755)
    expect(600 / zoom).toBeGreaterThanOrEqual(495)
  })
})

describe('interface size', () => {
  it('starts from the saved size and follows the window', async () => {
    m.saved = 125
    const win = fakeWindow(1100, 720)

    await followWindowSize(win)
    expect(win.webContents.getZoomFactor()).toBe(1.25)
    win.resizeTo(1920, 1080)

    expect(win.webContents.getZoomFactor()).toBe(1.7)
  })

  it('goes back to 100 % when the saved size is unknown', async () => {
    m.saved = 'huge'
    const win = fakeWindow(1100, 720)

    await followWindowSize(win)

    expect(win.webContents.getZoomFactor()).toBe(1)
  })

  it('changes by one step from the keyboard, tells the page and saves', async () => {
    const win = fakeWindow(1100, 720)
    await followWindowSize(win)

    interfaceSizeShortcuts.larger()

    expect(win.webContents.send).toHaveBeenCalledWith('interfaceSize', 110)
    expect(m.stored).toEqual([['interfaceSize', 110]])
  })

  it('refuses a size that is not offered', () => {
    registerInterfaceSizeHandlers()

    expect(() => m.handlers['set-interface-size']({}, 900)).toThrow('Unknown interface size')
  })
})
