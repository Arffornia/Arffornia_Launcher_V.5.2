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
    constructor(gameDir) {
      this.gameDir = gameDir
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

const { syncPack, readPackCache } = await import('../../src/main/packSync')

const BASE = 'https://test.arffornia.com/pack/config/launcher/'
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
    modListUrl: LIST,
    externalFilesUrl: BASE,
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
    expect(readPackCache(gameDir, LIST).map((f) => f.path)).toEqual([
      'mods/ae2.jar',
      'mods/arffornia.jar',
      'config/a.toml'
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
    expect(readPackCache(gameDir, LIST)).toBeNull()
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

  it('ignores a verified pack saved for another mod list', async () => {
    // Arrange
    await installOnce()
    failTimes('https://staging.arffornia.com/modList.json', 4)

    // Act
    const error = await run({ modListUrl: 'https://staging.arffornia.com/modList.json' }).catch(
      (e) => e
    )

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
    const files = readPackCache(gameDir, LIST)

    // Assert
    expect(files).toBeNull()
  })
})
