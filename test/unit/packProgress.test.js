import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPackProgress } from '../../src/main/packProgress'

const MB = 1024 * 1024
const file = (filePath, sync = async () => 'upToDate') => ({ getFilePath: () => filePath, sync })
let gameDir

beforeEach(() => {
  gameDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-progress-'))
  fs.mkdirSync(path.join(gameDir, 'mods'))
})
afterEach(() => {
  vi.useRealTimers()
  fs.rmSync(gameDir, { recursive: true, force: true })
})

describe('pack progress', () => {
  it('counts bytes, not files', () => {
    const onProgress = vi.fn()
    const { nexusCallback } = createPackProgress({
      gameDir,
      callback: { onProgress },
      files: [file('mods/big.jar'), file('mods/small.jar')],
      details: new Map([
        ['mods/big.jar', { name: 'Big Mod', size: 9 * MB }],
        ['mods/small.jar', { name: 'Small Mod', size: MB }]
      ])
    })

    nexusCallback.onProgress(1, 2, 'big.jar')
    nexusCallback.onProgress(2, 2, 'small.jar')

    expect(onProgress.mock.calls).toEqual([
      [0, 'big.jar', { kind: 'mods', displayName: 'Big Mod', index: 1, total: 2 }],
      [0.9, 'small.jar', { kind: 'mods', displayName: 'Small Mod', index: 2, total: 2 }]
    ])
  })

  it('gives a mod of unknown size the average weight', () => {
    const onProgress = vi.fn()
    const { nexusCallback } = createPackProgress({
      gameDir,
      callback: { onProgress },
      files: [file('mods/a.jar'), file('mods/unknown.jar')],
      details: new Map([['mods/a.jar', { size: 4 * MB }]])
    })

    nexusCallback.onProgress(2, 2, 'unknown.jar')

    expect(onProgress.mock.calls[0][0]).toBe(0.5)
  })

  it('moves while a large mod downloads, whatever an older download left behind', async () => {
    vi.useFakeTimers()
    const onProgress = vi.fn()
    let finish
    const big = file('mods/big.jar', () => new Promise((resolve) => (finish = resolve)))
    const { nexusCallback, watch } = createPackProgress({
      gameDir,
      callback: { onProgress },
      files: [big],
      details: new Map([['mods/big.jar', { size: 4 * MB }]])
    })
    watch(big)

    nexusCallback.onProgress(1, 1, 'big.jar')
    fs.writeFileSync(path.join(gameDir, 'mods/big.jar.dead.part'), Buffer.alloc(3 * MB))
    const synced = big.sync()
    fs.writeFileSync(path.join(gameDir, 'mods/big.jar.0a1b2c.part'), Buffer.alloc(MB))
    vi.advanceTimersByTime(300)
    finish('downloaded')

    expect(onProgress.mock.lastCall[0]).toBe(0.25)
    expect(await synced).toBe('downloaded')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('waits for the next look when the part cannot be read', async () => {
    vi.useFakeTimers()
    const onProgress = vi.fn()
    let finish
    const big = file('mods/big.jar', () => new Promise((resolve) => (finish = resolve)))
    const { nexusCallback, watch } = createPackProgress({
      gameDir,
      callback: { onProgress },
      files: [big],
      details: new Map([['mods/big.jar', { size: 4 * MB }]])
    })
    watch(big)
    nexusCallback.onProgress(1, 1, 'big.jar')
    const synced = big.sync()
    fs.writeFileSync(path.join(gameDir, 'mods/big.jar.0a1b2c.part'), Buffer.alloc(MB))
    const stat = vi.spyOn(fs, 'statSync').mockImplementation(() => {
      throw Object.assign(new Error('held'), { code: 'EPERM' })
    })

    expect(() => vi.advanceTimersByTime(300)).not.toThrow()

    stat.mockRestore()
    finish('downloaded')
    await synced
    expect(onProgress).toHaveBeenCalledTimes(1)
  })
})
