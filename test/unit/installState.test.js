import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const readPackState = vi.hoisted(() => vi.fn())
vi.mock('../../src/main/packSync', () => ({ readPackState }))

const { readInstallState } = await import('../../src/main/installState')

const GAME_FILES = [
  'neoforgeInstaller/forge-21.1.172-installer.jar',
  'versions/1.21.1/1.21.1.json',
  'versions/1.21.1/1.21.1.jar',
  'forge/1.21.1/version.json',
  'assets/indexes/1.21.1.verified.json'
]

let gameDir
const state = (isJavaInstalled = true) =>
  readInstallState({
    settings: {
      GAME_DIR: gameDir,
      GAME_VERSION: '1.21.1',
      MOD_LOADER_VERSION: '21.1.172',
      PACK_CONFIG_URL: 'https://example.invalid/config/',
      ENVIRONMENT: { id: 'staging' }
    },
    isJavaInstalled: () => isJavaInstalled,
    logger: { warn: vi.fn() }
  })

beforeEach(() => {
  gameDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-install-'))
  readPackState.mockReset().mockResolvedValue('ready')
  for (const file of GAME_FILES) {
    fs.mkdirSync(path.dirname(path.join(gameDir, file)), { recursive: true })
    fs.writeFileSync(path.join(gameDir, file), 'x')
  }
})
afterEach(() => fs.rmSync(gameDir, { recursive: true, force: true }))

describe('readInstallState', () => {
  it('is ready when Java, Minecraft, NeoForge and the pack are there', async () => {
    expect(await state()).toBe('ready')
  })

  it.each(GAME_FILES)('is missing without %s', async (file) => {
    fs.rmSync(path.join(gameDir, file))

    expect(await state()).toBe('missing')
  })

  it('is missing without Java', async () => {
    expect(await state(false)).toBe('missing')
  })

  it('is an update when only the pack changed', async () => {
    readPackState.mockResolvedValue('update')

    expect(await state()).toBe('update')
  })
})
