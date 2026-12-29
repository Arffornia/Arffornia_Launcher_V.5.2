import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  responses: new Map(),
  failures: new Map(),
  requested: [],
  updateResults: [],
  instances: [],
  synced: [],
  syncFailures: [],
  syncsFiles: false
}))

vi.mock('axios', () => ({
  default: {
    get: vi.fn(async (url) => {
      m.requested.push(url)
      const queue = m.failures.get(url)
      if (queue?.length) throw queue.shift()()
      if (!m.responses.has(url)) {
        throw Object.assign(new Error('Request failed with status code 404'), {
          response: { status: 404 }
        })
      }
      return { data: m.responses.get(url) }
    })
  }
}))

vi.mock('@arffornia/nexus_mods', () => {
  class ModFile {
    constructor(filePath, hash, hashType, url) {
      Object.assign(this, { filePath, hash, hashType, url })
    }
    getFilePath() {
      return this.filePath
    }
    async sync() {
      m.synced.push(this.filePath)
      const failure = m.syncFailures.shift()
      if (failure) throw failure
      return 'downloaded'
    }
    getHash() {
      return this.hash
    }
    gethashType() {
      return this.hashType
    }
    getUrl() {
      return this.url
    }
  }
  class NexusMods {
    constructor(gameDir, callback) {
      this.gameDir = gameDir
      this.callback = callback
      this.files = []
      this.updateArgs = null
      m.instances.push(this)
    }
    addModFile(f) {
      this.files.push(f)
    }
    async loadModsFromJson(json) {
      for (const r of JSON.parse(json).mods['github-releases'] ?? []) {
        this.addModFile(
          new ModFile(
            `mods/${r.assetName}`,
            'c'.repeat(40),
            'SHA1',
            `https://gh.test/${r.assetName}`
          )
        )
      }
    }
    async loadExternalFiles(baseUrl, json) {
      for (const f of JSON.parse(json).files) {
        this.addModFile(new ModFile(f.path, f.hash, 'SHA1', `${baseUrl}storage/${f.path}`))
      }
    }
    async updateMods(...args) {
      this.updateArgs = args
      this.files.forEach((f, i) =>
        this.callback.onProgress(i + 1, this.files.length, path.basename(f.filePath))
      )
      if (m.syncsFiles) {
        const failures = []
        for (const f of this.files) {
          await f.sync().catch((e) => failures.push({ name: f.filePath, error: e.message }))
        }
        return { failures }
      }
      return m.updateResults.shift() ?? { failures: [] }
    }
  }
  return { NexusMods, ModFile, getHashTypeFromStr: (s) => s.toUpperCase() }
})

const { peekPack, readPackState, syncPack, readPackCache } = await import('../../src/main/packSync')

const CONFIG = 'https://test.arffornia.com/pack/config/'
const PACKS = `${CONFIG}packs.json`
const BASE = `${CONFIG}launcher/`
const LIST = `${BASE}modList.json`
const LOCK = `${BASE}modList.lock.json`
const INDEX = `${BASE}index.json`
const SHA1 = 'a'.repeat(40)

const enotfound = () =>
  Object.assign(new Error('getaddrinfo ENOTFOUND test.arffornia.com'), {
    code: 'ENOTFOUND',
    hostname: 'test.arffornia.com'
  })
const failTimes = (url, n, make = enotfound) => m.failures.set(url, Array(n).fill(make))

const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
let gameDir
const run = (extra = {}) =>
  syncPack({
    gameDir,
    configUrl: CONFIG,
    environmentId: 'slot',
    logger,
    sleep: async () => {},
    ...extra
  })

beforeEach(() => {
  gameDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-pack-'))
  m.responses.clear()
  m.failures.clear()
  m.requested.length = 0
  m.updateResults.length = 0
  m.synced.length = 0
  m.syncFailures.length = 0
  m.syncsFiles = false
  m.instances.length = 0
  m.responses.set(
    LIST,
    JSON.stringify({
      mods: {
        curseforge: [{ projectId: 1, fileId: 2, displayName: 'AE2' }],
        modrinth: [],
        'github-releases': [{ assetName: 'arffornia.jar' }]
      }
    })
  )
  m.responses.set(
    LOCK,
    JSON.stringify({
      schema: 1,
      files: {
        'curseforge:1:2': {
          path: 'mods/ae2.jar',
          url: 'https://edge.forgecdn.net/ae2.jar',
          hashType: 'sha1',
          hash: SHA1
        }
      }
    })
  )
  m.responses.set(INDEX, JSON.stringify({ files: [{ path: 'config/a.toml', hash: SHA1 }] }))
})

afterEach(() => fs.rmSync(gameDir, { recursive: true, force: true }))

describe('syncPack online', () => {
  it('passes after the mod list fails twice on DNS, and reports the retries', async () => {
    // Arrange
    failTimes(LIST, 2)
    const onRetry = vi.fn()

    // Act
    const result = await run({ onRetry })

    // Assert
    expect(result).toEqual({ source: 'online', failures: [], network: null })
    expect(onRetry).toHaveBeenCalledTimes(2)
  })

  it('registers the locked, live and external files and saves them as the verified pack', async () => {
    // Act
    await run()

    // Assert
    expect(readPackCache(gameDir, (url) => url === LIST).map((f) => f.path)).toEqual([
      'mods/ae2.jar',
      'mods/arffornia.jar',
      'config/a.toml'
    ])
  })

  it('counts the mods apart from the settings of the pack', async () => {
    // Arrange
    const onProgress = vi.fn()

    // Act
    await run({ callback: { onProgress } })

    // Assert
    expect(onProgress.mock.calls.map(([, name, place]) => [name, place])).toMatchObject([
      ['ae2.jar', { kind: 'mods', index: 1, total: 2 }],
      ['arffornia.jar', { kind: 'mods', index: 2, total: 2 }],
      ['a.toml', { kind: 'files', index: 1, total: 1 }]
    ])
  })

  it('retries pack files that failed on the network, then succeeds', async () => {
    // Arrange
    m.updateResults.push({
      failures: [
        {
          stage: 'download',
          name: 'mods/ae2.jar',
          error: 'getaddrinfo ENOTFOUND edge.forgecdn.net'
        }
      ]
    })

    // Act
    const result = await run()

    // Assert
    expect(result.failures).toEqual([])
    expect(m.instances).toHaveLength(2)
  })

  describe('when mods/ holds files the pack does not have', () => {
    const syncDeleting = async (...deleted) => {
      m.updateResults.push({ failures: [], deleted })
      const onPlayerModsRemoved = vi.fn()
      await run({ onPlayerModsRemoved })
      return onPlayerModsRemoved
    }

    it('names the mods the player had added', async () => {
      const onPlayerModsRemoved = await syncDeleting('MyMinimap.jar', 'old.jar.disabled')

      expect(onPlayerModsRemoved.mock.calls).toEqual([[['MyMinimap.jar', 'old.jar.disabled']]])
    })

    it('says nothing about a mod dropped by a pack update', async () => {
      await run()

      const onPlayerModsRemoved = await syncDeleting('ae2.jar')

      expect(onPlayerModsRemoved).not.toHaveBeenCalled()
    })

    it('says nothing about files of the system or of a cut download', async () => {
      const onPlayerModsRemoved = await syncDeleting('.DS_Store', 'ae2.jar.0a1b2c.part')

      expect(onPlayerModsRemoved).not.toHaveBeenCalled()
    })

    it('names them even when a pack file fails, since they are already deleted', async () => {
      m.updateResults.push({
        failures: [{ stage: 'download', name: 'mods/ae2.jar', error: 'Hash mismatch for ae2' }],
        deleted: ['MyMinimap.jar']
      })
      const onPlayerModsRemoved = vi.fn()

      await run({ onPlayerModsRemoved })

      expect(onPlayerModsRemoved).toHaveBeenCalledWith(['MyMinimap.jar'])
    })
  })

  describe('when files fail one after the other', () => {
    const reset = () => Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })
    beforeEach(() => {
      m.syncsFiles = true
      const files = Array.from({ length: 700 }, (_, i) => ({ path: `config/${i}`, hash: SHA1 }))
      m.responses.set(INDEX, JSON.stringify({ files }))
    })

    it('stops trying the other files once the network is down, and says so', async () => {
      m.syncFailures.push(reset(), reset())

      const result = await run()

      expect(m.synced).toHaveLength(2)
      expect(result.network.kind).toBe('unreachable')
    })

    it('stops at the first file that timed out, it already waited for every try', async () => {
      m.syncFailures.push(
        Object.assign(new Error('timeout of 30000ms exceeded'), { code: 'ECONNABORTED' })
      )

      const result = await run()

      expect(m.synced).toHaveLength(1)
      expect(result.network.kind).toBe('timeout')
    })

    it('stops at the first file when the disk is full', async () => {
      m.syncFailures.push(Object.assign(new Error('ENOSPC: no space left'), { code: 'ENOSPC' }))

      await run()

      expect(m.synced).toHaveLength(1)
    })

    it('goes on after a single file that failed', async () => {
      m.syncFailures.push(reset(), null, reset())

      await run()

      expect(m.synced).toHaveLength(702)
    })
  })

  it('leaves timeouts to the retry of Nexus_Mods instead of multiplying it', async () => {
    // Arrange
    m.updateResults.push({
      failures: [{ stage: 'download', name: 'mods/ae2.jar', error: 'timeout of 30000ms exceeded' }]
    })

    // Act
    const result = await run()

    // Assert
    expect(m.instances).toHaveLength(1)
    expect(result.network).toEqual({ kind: 'timeout', host: null })
  })

  it('does not retry a hash mismatch and saves no verified pack', async () => {
    // Arrange
    const failure = { stage: 'download', name: 'mods/ae2.jar', error: 'Hash mismatch for x' }
    m.updateResults.push({ failures: [failure] })

    // Act
    const result = await run()

    // Assert
    expect(result).toEqual({ source: 'online', failures: [failure], network: null })
    expect(readPackCache(gameDir, (url) => url === LIST)).toBeNull()
  })

  it('gives up on pack files after 4 tries and describes the network failure', async () => {
    // Arrange
    const failure = {
      stage: 'download',
      name: 'mods/ae2.jar',
      error: 'getaddrinfo ENOTFOUND edge.forgecdn.net'
    }
    for (let i = 0; i < 4; i++) m.updateResults.push({ failures: [failure] })

    // Act
    const result = await run()

    // Assert
    expect(result.network).toEqual({ kind: 'unreachable', host: 'edge.forgecdn.net' })
  })

  it('resolves every mod online when the lock is missing (404)', async () => {
    // Arrange
    m.responses.delete(LOCK)

    // Act
    const result = await run()

    // Assert
    expect(result.failures).toEqual([])
    expect(logger.warn).toHaveBeenCalledWith(expect.stringContaining('No usable mod lock'))
  })
})

describe('syncPack with the verified pack cache', () => {
  async function installOnce() {
    await run()
    m.instances.length = 0
  }

  it('fails with the original network error when no verified pack exists', async () => {
    // Arrange
    failTimes(LIST, 4)

    // Act
    const error = await run().catch((e) => e)

    // Assert
    expect(error.code).toBe('ENOTFOUND')
  })

  it('launches from the verified pack when the mod list stays unreachable', async () => {
    // Arrange
    await installOnce()
    failTimes(LIST, 4)

    // Act
    const result = await run()

    // Assert
    expect(result).toEqual({
      source: 'cache',
      failures: [],
      network: { kind: 'unreachable', host: 'test.arffornia.com' }
    })
    expect(m.instances[0].files.map((f) => f.getFilePath())).toHaveLength(3)
  })

  it('only verifies files and never deletes anything in cache mode', async () => {
    // Arrange
    await installOnce()
    failTimes(LIST, 4)

    // Act
    await run()

    // Assert
    expect(m.instances[0].updateArgs).toEqual([true, false])
  })

  it('uses the verified pack when the lock is unreachable too', async () => {
    // Arrange
    await installOnce()
    failTimes(LOCK, 4)

    // Act
    const result = await run()

    // Assert
    expect(result.source).toBe('cache')
  })

  it('refuses the verified pack when installed files no longer match it', async () => {
    // Arrange
    await installOnce()
    failTimes(LIST, 4)
    m.updateResults.push({
      failures: [{ stage: 'download', name: 'mods/ae2.jar', error: 'getaddrinfo ENOTFOUND x' }]
    })

    // Act
    const error = await run().catch((e) => e)

    // Assert
    expect(error.code).toBe('ENOTFOUND')
  })

  it('checks the hash of mods but only the presence of configs the game rewrites', async () => {
    // Arrange
    await installOnce()
    failTimes(LIST, 4)
    fs.mkdirSync(path.join(gameDir, 'config'), { recursive: true })
    fs.writeFileSync(path.join(gameDir, 'config', 'a.toml'), 'edited by the game')

    // Act
    await run()

    // Assert
    expect(m.instances[0].files.map((f) => f.getFilePath())).toEqual([
      'mods/ae2.jar',
      'mods/arffornia.jar'
    ])
  })

  it('still requires configs that are missing', async () => {
    // Arrange
    await installOnce()
    failTimes(LIST, 4)

    // Act
    await run()

    // Assert
    expect(m.instances[0].files.map((f) => f.getFilePath())).toContain('config/a.toml')
  })

  it('ignores a verified pack saved for another environment', async () => {
    // Arrange
    const other = 'https://staging.arffornia.com/pack/config/'
    await installOnce()
    failTimes(`${other}packs.json`, 4)

    // Act
    const error = await run({ configUrl: other }).catch((e) => e)

    // Assert
    expect(error.code).toBe('ENOTFOUND')
  })

  it('launches from the verified pack when the pack choice stays unreachable', async () => {
    // Arrange
    await installOnce()
    failTimes(PACKS, 4)

    // Act
    const result = await run()

    // Assert
    expect(result.source).toBe('cache')
  })

  it('refuses the verified pack of the previous choice when the new pack is unreachable', async () => {
    // Arrange
    await installOnce()
    m.responses.set(PACKS, JSON.stringify({ schema: 1, packs: { slot: 'demo-launcher' } }))
    failTimes(`${CONFIG}demo-launcher/modList.json`, 4)

    // Act
    const error = await run().catch((e) => e)

    // Assert
    expect(error.code).toBe('ENOTFOUND')
  })

  it('does not fall back to the cache for a non-network error (404)', async () => {
    // Arrange
    await installOnce()
    m.responses.delete(LIST)

    // Act
    const error = await run().catch((e) => e)

    // Assert
    expect(error.response.status).toBe(404)
  })

  it('rejects a cache entry that escapes the game folder', async () => {
    // Arrange
    await installOnce()
    const file = path.join(gameDir, '.arffornia', 'verified-pack.json')
    const cache = JSON.parse(fs.readFileSync(file, 'utf8'))
    cache.files[0].path = '../../.bashrc'
    fs.writeFileSync(file, JSON.stringify(cache))

    // Act
    const files = readPackCache(gameDir, (url) => url === LIST)

    // Assert
    expect(files).toBeNull()
  })
})

describe('syncPack with a pack choice', () => {
  const DEMO = `${CONFIG}demo-launcher/`
  const choose = (packs, schema = 1) => m.responses.set(PACKS, JSON.stringify({ schema, packs }))

  function publishDemo() {
    m.responses.set(
      `${DEMO}modList.json`,
      JSON.stringify({
        mods: { curseforge: [], modrinth: [], 'github-releases': [{ assetName: 'arffornia.jar' }] }
      })
    )
    m.responses.set(
      `${DEMO}index.json`,
      JSON.stringify({ files: [{ path: 'config/demo.toml', hash: SHA1 }] })
    )
  }

  it('installs the pack published for its environment', async () => {
    // Arrange
    choose({ production: 'launcher', slot: 'demo-launcher' })
    publishDemo()

    // Act
    await run()

    // Assert
    expect(m.instances[0].files.map((f) => f.getFilePath())).toEqual([
      'mods/arffornia.jar',
      'config/demo.toml'
    ])
  })

  it('tells which pack would be installed, or nothing when the choice cannot be read', async () => {
    const peek = () => peekPack({ configUrl: CONFIG, environmentId: 'slot' })
    choose({ slot: 'demo-launcher' })
    const readable = await peek()
    failTimes(PACKS, 1)
    const unreachable = await peek()

    expect([readable, unreachable]).toEqual(['demo-launcher', null])
  })

  it('installs the default pack when the choice does not name its environment', async () => {
    // Arrange
    choose({ production: 'demo-launcher' })

    // Act
    await run()

    // Assert
    expect(m.requested).toContain(LIST)
  })

  it.each([
    ['an unknown schema', { slot: 'launcher' }, 2],
    ['a path instead of a folder name', { slot: '../../evil' }, 1],
    ['a missing list', undefined, 1]
  ])('installs nothing when the choice has %s', async (_, packs, schema) => {
    // Arrange
    choose(packs, schema)

    // Act
    const error = await run().catch((e) => e)

    // Assert
    expect(error).toBeInstanceOf(Error)
    expect(m.instances).toHaveLength(0)
  })

  it('removes the files of the previous pack and keeps those of the player', async () => {
    // Arrange
    await run()
    choose({ slot: 'demo-launcher' })
    publishDemo()
    fs.mkdirSync(path.join(gameDir, 'config'), { recursive: true })
    for (const file of ['config/a.toml', 'config/demo.toml', 'options.txt']) {
      fs.writeFileSync(path.join(gameDir, file), '')
    }

    // Act
    await run()

    // Assert
    expect(fs.readdirSync(path.join(gameDir, 'config'))).toEqual(['demo.toml'])
    expect(fs.existsSync(path.join(gameDir, 'options.txt'))).toBe(true)
  })

  it('keeps the files of the previous pack while the new one is incomplete', async () => {
    // Arrange
    await run()
    choose({ slot: 'demo-launcher' })
    publishDemo()
    fs.mkdirSync(path.join(gameDir, 'config'), { recursive: true })
    fs.writeFileSync(path.join(gameDir, 'config/a.toml'), '')
    m.updateResults.push({
      failures: [{ stage: 'download', name: 'mods/arffornia.jar', error: 'Hash mismatch for x' }]
    })

    // Act
    await run()

    // Assert
    expect(fs.existsSync(path.join(gameDir, 'config/a.toml'))).toBe(true)
  })
})

describe('readPackState', () => {
  const state = () => readPackState({ gameDir, configUrl: CONFIG, environmentId: 'slot', logger })
  const writePackFiles = () => {
    for (const file of ['mods/ae2.jar', 'mods/arffornia.jar', 'config/a.toml']) {
      fs.mkdirSync(path.dirname(path.join(gameDir, file)), { recursive: true })
      fs.writeFileSync(path.join(gameDir, file), 'x')
    }
  }
  const install = async () => {
    await run()
    writePackFiles()
  }

  it('is missing before the first install', async () => {
    expect(await state()).toBe('missing')
  })

  it('is ready once the published pack is installed', async () => {
    await install()

    expect(await state()).toBe('ready')
  })

  it('is missing when a file of the pack is gone', async () => {
    await install()
    fs.rmSync(path.join(gameDir, 'mods/ae2.jar'))

    expect(await state()).toBe('missing')
  })

  it('is an update when a mod changed online', async () => {
    await install()
    m.responses.set(LOCK, m.responses.get(LOCK).replace(SHA1, 'd'.repeat(40)))

    expect(await state()).toBe('update')
  })

  it('is an update when the pack dropped a file', async () => {
    await install()
    m.responses.set(INDEX, JSON.stringify({ files: [] }))

    expect(await state()).toBe('update')
  })

  it('is an update when the environment moved to another pack', async () => {
    await install()
    m.responses.set(PACKS, JSON.stringify({ schema: 1, packs: { slot: 'other' } }))

    expect(await state()).toBe('update')
  })

  it('trusts the installed pack when the published one cannot be read', async () => {
    await install()
    failTimes(LIST, 1)

    expect(await state()).toBe('ready')
  })
})
