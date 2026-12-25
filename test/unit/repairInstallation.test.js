import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  isJavaRunning: false,
  root: '',
  downloadNeoforge: vi.fn(),
  downloadAndExtract: vi.fn(),
  syncPack: vi.fn(),
  launchMSAuth: vi.fn(),
  notifications: []
}))

vi.mock('electron', () => ({ app: { getVersion: () => '1.0.0' } }))
vi.mock('../../src/main/index.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  addNotification: (message, type) => m.notifications.push({ message, type }),
  getMainWindow: () => null
}))
vi.mock('../../src/main/launcherSettings', () => ({
  launcherSettings: {
    get GAME_DIR() {
      return path.join(m.root, 'game')
    },
    get JAVA_DIR() {
      return path.join(m.root, 'java')
    },
    JAVA_VERSION: '21',
    GAME_VERSION: '1.21.1',
    MOD_LOADER_VERSION: '21.1.172',
    PACK_CONFIG_URL: 'https://example.invalid/config/',
    ENVIRONMENT: { id: 'production' }
  }
}))
vi.mock('../../src/main/ipc', () => ({ handle: vi.fn() }))
vi.mock('../../src/main/launchSplash', () => ({ openLaunchSplash: vi.fn() }))
vi.mock('../../src/main/user', () => ({ default: { getLang: () => 'fr' } }))
vi.mock('../../src/main/ipcHandlers/nexusSaverHandler', () => ({ saver: { load: vi.fn() } }))
vi.mock('../../src/main/msAuthManager', () => ({ launchMSAuth: m.launchMSAuth }))
vi.mock('../../src/main/neoforgeDownloader', () => ({ downloadNeoforge: m.downloadNeoforge }))
vi.mock('../../src/main/utils', () => ({ getArchType: () => 'x64', getOsType: () => 'linux' }))
vi.mock('@arffornia/nexus_java', () => ({
  NexusJava: class {
    getJavaPath() {
      return '/java/bin/java'
    }
    isJavaInstalled() {
      return fs.existsSync(path.join(m.root, 'java', 'bin'))
    }
    getArchivePath() {
      return path.join(m.root, 'java', 'archive.zip')
    }
    downloadAndExtract() {
      return m.downloadAndExtract()
    }
  },
  JavaType: { JRE: 'jre' },
  JavaVersionInfo: class {}
}))
vi.mock('../../src/main/runningProgram', () => ({ isProgramRunning: () => m.isJavaRunning }))
vi.mock('../../src/main/packSync', () => ({
  syncPack: m.syncPack,
  PACK_CACHE_FILE: '.arffornia/verified-pack.json'
}))

const write = (relative) => {
  const file = path.join(m.root, relative)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, 'x')
}
const exists = (relative) => fs.existsSync(path.join(m.root, relative))

let manager
beforeEach(async () => {
  vi.resetModules()
  m.root = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-repair-'))
  m.notifications.length = 0
  m.downloadNeoforge.mockReset().mockResolvedValue('/tmp/installer.jar')
  m.downloadAndExtract.mockReset().mockResolvedValue(undefined)
  m.syncPack.mockReset().mockResolvedValue({ source: 'online', failures: [], network: null })
  manager = await import('../../src/main/minecraftManager')
})
afterEach(() => {
  fs.rmSync(m.root, { recursive: true, force: true })
})

describe('repairInstallation', () => {
  it('drops the reusable installs and keeps the player files', async () => {
    for (const f of [
      'game/versions/1.21.1/1.21.1.jar',
      'game/natives/1.21.1/lib.so',
      'game/forge/neoforge/x.json',
      'game/.arffornia/verified-pack.json',
      'java/bin/java',
      'game/saves/World/level.dat',
      'game/options.txt',
      'game/screenshots/a.png'
    ])
      write(f)

    const result = await manager.repairInstallation()

    expect(result).toEqual({ ok: true })
    expect(
      ['versions', 'natives', 'forge', '.arffornia/verified-pack.json'].map((d) =>
        exists(`game/${d}`)
      )
    ).toEqual([false, false, false, false])
    expect(
      ['game/saves/World/level.dat', 'game/options.txt', 'game/screenshots/a.png'].every(exists)
    ).toBe(true)
  })

  it('has the next launch check every sound and texture again, without dropping them', async () => {
    write('game/assets/indexes/1.21.1.verified.json')
    write('game/assets/objects/ab/abcd')

    await manager.repairInstallation()

    expect(exists('game/assets/indexes/1.21.1.verified.json')).toBe(false)
    expect(exists('game/assets/objects/ab/abcd')).toBe(true)
  })

  it('downloads Java and the NeoForge installer again, then syncs the pack', async () => {
    write('java/bin/java')

    await manager.repairInstallation()

    expect(m.downloadAndExtract).toHaveBeenCalledOnce()
    expect(m.downloadNeoforge.mock.calls[0][2]).toBe(true)
    expect(m.syncPack).toHaveBeenCalledOnce()
    expect(m.notifications).toEqual([{ message: 'notifications.repair_done', type: 'msg' }])
  })

  it('reports a failure when some files could not be verified', async () => {
    m.syncPack.mockResolvedValue({ source: 'online', failures: [{ name: 'a.jar' }], network: null })

    const result = await manager.repairInstallation()

    expect(result).toEqual({ ok: false })
    expect(m.notifications).toEqual([{ message: 'notifications.repair_failed', type: 'error' }])
  })

  it('refuses while the game runs', async () => {
    m.launchMSAuth.mockResolvedValue({ access_token: 'token' })
    m.downloadNeoforge.mockImplementation(() => new Promise(() => {}))
    manager.launchMC()
    await vi.waitFor(() => expect(m.downloadNeoforge).toHaveBeenCalled())

    const result = await manager.repairInstallation()

    expect(result).toEqual({ ok: false, reason: 'game_running' })
  })

  it('refuses while a game started by an earlier launcher runs', async () => {
    m.isJavaRunning = true
    const result = await manager.repairInstallation()
    m.isJavaRunning = false

    expect(result).toEqual({ ok: false, reason: 'game_running' })
    expect(m.downloadAndExtract).not.toHaveBeenCalled()
  })

  it('blocks a launch while a repair runs', async () => {
    let finish
    m.syncPack.mockImplementation(() => new Promise((resolve) => (finish = resolve)))
    const repair = manager.repairInstallation()
    await vi.waitFor(() => expect(m.syncPack).toHaveBeenCalled())

    await manager.launchMC()
    finish({ source: 'online', failures: [], network: null })
    await repair

    expect(m.notifications[0]).toEqual({ message: 'notifications.repair_running', type: 'error' })
  })
})
