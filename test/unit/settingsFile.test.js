import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NexusSaver } from '@arffornia/nexus_saver'
import { SETTINGS_FILE, withSettingsRepair } from '../../src/main/settingsFile'

let dir, file, warn, saver
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-settings-'))
  file = path.join(dir, SETTINGS_FILE)
  warn = vi.fn()
  saver = withSettingsRepair(new NexusSaver(dir), { dir, warn })
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

describe('settings file', () => {
  it.each([
    ['empty', ''],
    ['cut', '{\n  "lang": "fr",\n  "refr'],
    ['not an object', 'null']
  ])('is usable again when it was left %s', async (_what, content) => {
    fs.writeFileSync(file, content)

    expect(await saver.load('refresh-token')).toBe('')
    await saver.save('lang', 'fr')

    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual({ lang: 'fr' })
    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('is left alone when it is sound', async () => {
    await saver.save('lang', 'fr')
    await saver.save('allocatedRam', '4')
    await saver.delete('lang')

    expect(await saver.load('allocatedRam')).toBe('4')
    expect(warn).not.toHaveBeenCalled()
  })

  it.skipIf(process.platform === 'win32')('keeps its owner-only rights once repaired', async () => {
    fs.writeFileSync(file, '')
    fs.chmodSync(file, 0o600)

    await saver.load('lang')

    expect(fs.statSync(file).mode & 0o777).toBe(0o600)
  })
})
