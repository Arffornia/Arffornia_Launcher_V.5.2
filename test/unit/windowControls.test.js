import { beforeEach, describe, expect, it, vi } from 'vitest'

const handlers = new Map()
const win = vi.hoisted(() => ({ minimize: vi.fn(), close: vi.fn() }))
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

  it('refuses a call from another page', () => {
    const foreign = { sender: 'app', senderFrame: { url: 'https://evil.example/', parent: null } }

    expect(() => handlers.get('window-close')(foreign)).toThrow()
    expect(win.close).not.toHaveBeenCalled()
  })
})
