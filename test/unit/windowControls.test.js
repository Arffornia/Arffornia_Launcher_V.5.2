import { beforeEach, describe, expect, it, vi } from 'vitest'

const handlers = new Map()
const win = vi.hoisted(() => {
  const state = { maximized: false }
  return {
    state,
    minimize: vi.fn(),
    close: vi.fn(),
    isMaximized: () => state.maximized,
    maximize: vi.fn(() => (state.maximized = true)),
    unmaximize: vi.fn(() => (state.maximized = false))
  }
})
const fromWebContents = vi.hoisted(() => vi.fn())

vi.mock('electron', () => ({
  ipcMain: { handle: (channel, fn) => handlers.set(channel, fn) },
  BrowserWindow: { fromWebContents },
  shell: { openExternal: vi.fn() }
}))
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: false } }))
vi.mock('../../src/main/index.js', () => ({ logger: { warn: vi.fn() } }))

const { registerUtilsManagerHandlers } =
  await import('../../src/main/ipcHandlers/utilsManagerHandler')

const appEvent = (sender) => ({
  sender,
  senderFrame: { url: 'file:///app/out/renderer/index.html', parent: null }
})

beforeEach(() => {
  handlers.clear()
  vi.clearAllMocks()
  win.state.maximized = false
  fromWebContents.mockImplementation((sender) => (sender === 'app' ? win : null))
  registerUtilsManagerHandlers()
})

describe('frameless window controls', () => {
  it('minimizes the window that asked', async () => {
    await handlers.get('window-minimize')(appEvent('app'))

    expect(win.minimize).toHaveBeenCalledOnce()
  })

  it('closes the window that asked', async () => {
    await handlers.get('window-close')(appEvent('app'))

    expect(win.close).toHaveBeenCalledOnce()
  })

  it('maximizes a restored window and reports it maximized', async () => {
    const maximized = await handlers.get('window-toggle-maximize')(appEvent('app'))

    expect(maximized).toBe(true)
  })

  it('restores a maximized window and reports it restored', async () => {
    win.state.maximized = true

    const maximized = await handlers.get('window-toggle-maximize')(appEvent('app'))

    expect(maximized).toBe(false)
  })

  it('tells the page whether its window is maximized', async () => {
    win.state.maximized = true

    expect(await handlers.get('window-is-maximized')(appEvent('app'))).toBe(true)
  })

  it('refuses to maximize from another page', () => {
    const foreign = { sender: 'app', senderFrame: { url: 'https://evil.example/', parent: null } }

    expect(() => handlers.get('window-toggle-maximize')(foreign)).toThrow()
    expect(win.maximize).not.toHaveBeenCalled()
  })

  it('refuses a call from another page', () => {
    const foreign = { sender: 'app', senderFrame: { url: 'https://evil.example/', parent: null } }

    expect(() => handlers.get('window-close')(foreign)).toThrow()
    expect(win.close).not.toHaveBeenCalled()
  })
})
