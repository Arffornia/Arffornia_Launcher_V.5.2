import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ handlers: new Map(), openPath: vi.fn(), root: '' }))

vi.mock('electron', () => ({
  ipcMain: { handle: (channel, fn) => m.handlers.set(channel, fn) },
  shell: { openPath: m.openPath },
  app: {}
}))
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: false } }))
vi.mock('../../src/main/launcherSettings', () => ({
  launcherSettings: {
    get GAME_DIR() {
      return m.root
    }
  }
}))
vi.mock('../../src/main/minecraftManager', () => ({ gameIsRunning: () => false }))
vi.mock('../../src/main/environment', () => ({ writeEnvironment: vi.fn() }))

const { registerOtherHandlers } = await import('../../src/main/ipcHandlers/otherHandlers')

const appEvent = { senderFrame: { url: 'file:///app/out/renderer/index.html', parent: null } }

beforeEach(() => {
  m.root = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-folders-'))
  m.handlers.clear()
  m.openPath.mockReset().mockResolvedValue('')
  registerOtherHandlers()
})
afterEach(() => fs.rmSync(m.root, { recursive: true, force: true }))

describe('game folder handlers', () => {
  it.each([
    ['open-logs-folder', 'logs'],
    ['open-crash-reports-folder', 'crash-reports']
  ])('%s opens <game>/%s, created when missing, ignoring any argument', async (channel, dir) => {
    await m.handlers.get(channel)(appEvent, '/etc')

    expect(m.openPath).toHaveBeenCalledWith(path.join(m.root, dir))
    expect(fs.existsSync(path.join(m.root, dir))).toBe(true)
  })

  it('refuses a call from a frame that is not the app', () => {
    const frame = { senderFrame: { url: 'https://arffornia.com/', parent: null } }

    expect(() => m.handlers.get('open-logs-folder')(frame)).toThrow(/untrusted sender/)
  })
})
