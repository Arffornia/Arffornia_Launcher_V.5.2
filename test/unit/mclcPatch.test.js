import crypto from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createRequire } from 'module'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const require = createRequire(import.meta.url)
const Handler = require('minecraft-launcher-core/components/handler')

const sha1 = (text) => crypto.createHash('sha1').update(text).digest('hex')

let root
let handler
let downloads

function makeHandler(overrides = {}) {
  const client = { emit: vi.fn(), options: {} }
  client.options = {
    root,
    overrides: {
      assetRoot: path.join(root, 'assets'),
      url: { resource: 'https://res' },
      ...overrides
    },
    version: { number: '1.21.1' }
  }
  const instance = new Handler(client)
  downloads = []
  instance.downloadAsync = vi.fn(async (url, directory, name) => {
    downloads.push(name)
    fs.mkdirSync(directory, { recursive: true })
    fs.writeFileSync(path.join(directory, name), contents[name])
    return { failed: false, asset: null }
  })
  return instance
}

let contents

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-mclc-'))
  contents = {}
})

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true })
})

describe('library verification', () => {
  const library = (jarSha1) => ({
    name: 'org.example:lib:1.0',
    downloads: {
      artifact: { path: 'org/example/lib/1.0/lib-1.0.jar', sha1: jarSha1, url: 'https://x/lib.jar' }
    }
  })

  it('re-downloads a library jar whose hash does not match', async () => {
    contents['lib-1.0.jar'] = 'good'
    handler = makeHandler()
    const jarDir = path.join(root, 'libraries', 'org/example/lib/1.0')
    fs.mkdirSync(jarDir, { recursive: true })
    fs.writeFileSync(path.join(jarDir, 'lib-1.0.jar'), 'truncated')

    await handler.downloadToDirectory(
      path.join(root, 'libraries'),
      [library(sha1('good'))],
      'classes'
    )

    expect(downloads).toEqual(['lib-1.0.jar'])
  })

  it('keeps a library jar whose hash matches', async () => {
    handler = makeHandler()
    const jarDir = path.join(root, 'libraries', 'org/example/lib/1.0')
    fs.mkdirSync(jarDir, { recursive: true })
    fs.writeFileSync(path.join(jarDir, 'lib-1.0.jar'), 'good')

    await handler.downloadToDirectory(
      path.join(root, 'libraries'),
      [library(sha1('good'))],
      'classes'
    )

    expect(downloads).toEqual([])
  })
})

describe('interrupted Minecraft downloads', () => {
  const cut = Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })
  const jarPath = () => path.join(root, 'versions', '1.21.1', '1.21.1.jar')

  function withVersion(overrides) {
    handler = makeHandler(overrides)
    handler.options.directory = path.join(root, 'versions', '1.21.1')
    handler.version = { downloads: { client: { url: 'https://x/client.jar', sha1: sha1('jar') } } }
    fs.mkdirSync(handler.options.directory, { recursive: true })
  }

  it('does not accept a truncated Minecraft jar', async () => {
    withVersion()
    fs.writeFileSync(jarPath(), 'j')

    expect(await handler.hasValidJar(jarPath())).toBe(false)
  })

  it('stops the launch and keeps nothing when the Minecraft jar is cut', async () => {
    withVersion()
    contents['1.21.1.jar'] = 'j'
    handler.lastDownloadError = cut

    await expect(handler.getJar()).rejects.toMatchObject({ cause: cut })

    expect(fs.readdirSync(handler.options.directory)).toEqual([])
  })

  it('stops the launch when a library is still damaged after its download', async () => {
    handler = makeHandler()
    contents['lib-1.0.jar'] = 'l'
    const artifact = { path: 'org/lib-1.0.jar', sha1: sha1('lib'), url: 'https://x/lib.jar' }
    const library = { name: 'org:lib:1.0', downloads: { artifact } }

    await expect(
      handler.downloadToDirectory(path.join(root, 'libraries'), [library], 'classes')
    ).rejects.toThrow(/lib-1\.0\.jar/)
  })

  it('reports the network error when the version list cannot be fetched on a first install', async () => {
    withVersion({ url: { meta: 'https://meta' } })
    handler.baseRequest = { get: (url, done) => done(cut) }

    await expect(handler.getVersion()).rejects.toMatchObject({
      code: 'ECONNRESET',
      requestUrl: 'https://meta/mc/game/version_manifest.json'
    })
  })

  it('gives up on a dead connection after a few assets, not after all of them', async () => {
    handler = makeHandler({ maxSockets: 2 })
    handler.version = { assetIndex: { url: 'unused' } }
    handler.downloadAsync = vi.fn(async () => {})
    const objects = {}
    for (let i = 0; i < 500; i++) objects[`${i}.png`] = { hash: sha1(String(i)), size: 1 }
    const indexes = path.join(root, 'assets', 'indexes')
    fs.mkdirSync(indexes, { recursive: true })
    fs.writeFileSync(path.join(indexes, '1.21.1.json'), JSON.stringify({ objects }))

    await expect(handler.getAssets()).rejects.toThrow(/Could not download/)

    expect(handler.downloadAsync.mock.calls.length).toBeLessThan(20)
  })
})

describe('asset verification', () => {
  const assetsDir = () => path.join(root, 'assets')
  const objectPath = (hash) => path.join(assetsDir(), 'objects', hash.slice(0, 2), hash)

  function seedIndex(files) {
    const objects = {}
    for (const [name, body] of Object.entries(files)) {
      objects[name] = { hash: sha1(body), size: body.length }
      contents[sha1(body)] = body
    }
    fs.mkdirSync(path.join(assetsDir(), 'indexes'), { recursive: true })
    fs.writeFileSync(path.join(assetsDir(), 'indexes', '1.21.1.json'), JSON.stringify({ objects }))
    return objects
  }

  function placeObject(body, onDisk = body) {
    const hash = sha1(body)
    fs.mkdirSync(path.dirname(objectPath(hash)), { recursive: true })
    fs.writeFileSync(objectPath(hash), onDisk)
  }

  async function run(overrides) {
    handler = makeHandler(overrides)
    handler.version = { assetIndex: { url: 'unused' } }
    await handler.getAssets()
  }

  it('re-downloads a corrupt asset on the first launch', async () => {
    seedIndex({ 'a.png': 'aaa' })
    placeObject('aaa', 'corrupted')

    await run()

    expect(downloads).toEqual([sha1('aaa')])
  })

  it('downloads a file once when several assets share it, as Minecraft sounds do', async () => {
    seedIndex({ 'dig/cloth4.ogg': 'same', 'step/cloth4.ogg': 'same' })
    handler = makeHandler()
    handler.version = { assetIndex: { url: 'unused' } }
    // Like a real download: the file is emptied, then filled a little later.
    let delayMs = 5
    handler.downloadAsync = vi.fn(async (url, directory, name) => {
      const file = path.join(directory, name)
      fs.mkdirSync(directory, { recursive: true })
      fs.writeFileSync(file, '')
      await new Promise((resolve) => setTimeout(resolve, (delayMs += 20)))
      fs.writeFileSync(file, contents[name].slice(0, 2))
      await new Promise((resolve) => setTimeout(resolve, delayMs))
      fs.writeFileSync(file, contents[name])
    })

    await handler.getAssets()

    expect(handler.downloadAsync).toHaveBeenCalledTimes(1)
  })

  it('skips hashing on the next launch once the files were verified', async () => {
    seedIndex({ 'a.png': 'aaa' })
    placeObject('aaa')
    await run()
    const hashSpy = vi.spyOn(Handler.prototype, 'checkSum')

    await run()

    expect(hashSpy).not.toHaveBeenCalled()
  })

  it('still downloads an asset that went missing after verification', async () => {
    seedIndex({ 'a.png': 'aaa' })
    placeObject('aaa')
    await run()
    fs.rmSync(objectPath(sha1('aaa')))

    await run()

    expect(downloads).toEqual([sha1('aaa')])
  })

  it('hashes everything again when the index changes', async () => {
    seedIndex({ 'a.png': 'aaa' })
    placeObject('aaa')
    await run()
    seedIndex({ 'a.png': 'aaa', 'b.png': 'bbb' })
    placeObject('bbb', 'corrupted')

    await run()

    expect(downloads).toEqual([sha1('bbb')])
  })

  it('repairs a corrupt asset when a full verification is requested', async () => {
    seedIndex({ 'a.png': 'aaa' })
    placeObject('aaa')
    await run()
    fs.writeFileSync(objectPath(sha1('aaa')), 'corrupted')

    await run({ verifyAssets: true })

    expect(downloads).toEqual([sha1('aaa')])
  })

  it('stops the launch, without the verified stamp, when an asset is still missing', async () => {
    seedIndex({ 'a.png': 'aaa' })
    handler = makeHandler()
    handler.version = { assetIndex: { url: 'unused' } }
    handler.downloadAsync = vi.fn(async () => false)

    await expect(handler.getAssets()).rejects.toThrow(/Could not download/)

    expect(fs.existsSync(path.join(assetsDir(), 'indexes', '1.21.1.verified.json'))).toBe(false)
  })
})
