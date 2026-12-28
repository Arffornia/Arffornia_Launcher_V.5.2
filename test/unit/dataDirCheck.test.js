import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import messages from '../../src/shared/startupProblem.json'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-start-'))
const m = vi.hoisted(() => ({ locale: 'fr-FR', showErrorBox: null, exit: null, onReady: null }))

vi.mock('electron', () => ({
  app: {
    getLocale: () => m.locale,
    whenReady: () => ({ then: (callback) => (m.onReady = callback) }),
    exit: (code) => m.exit(code)
  },
  dialog: { showErrorBox: (...args) => m.showErrorBox(...args) }
}))
vi.mock('../../src/main/launcherSettings', () => ({ launcherSettings: { GAME_DIR: dir } }))

const { dataDirProblem, startupProblemText, stopOnDataDirProblem } =
  await import('../../src/main/dataDirCheck')

const refusing = (code) => ({
  mkdirSync: () => {},
  writeFileSync: () => {
    throw Object.assign(new Error(`${code}: write`), { code })
  },
  rmSync: () => {}
})

beforeEach(() => {
  m.showErrorBox = vi.fn()
  m.exit = vi.fn()
  m.onReady = null
})
afterEach(() => vi.restoreAllMocks())

describe('dataDirProblem', () => {
  it('finds nothing wrong with a usable folder, creates it and leaves no file in it', () => {
    const gameDir = path.join(dir, 'beta', 'staging')

    expect(dataDirProblem(gameDir)).toBeNull()

    expect(fs.readdirSync(gameDir)).toEqual([])
  })

  it.each([
    ['ENOSPC', 'disk_full'],
    ['EACCES', 'not_writable'],
    ['EROFS', 'not_writable']
  ])('names the problem behind %s', (code, expected) => {
    expect(dataDirProblem(dir, refusing(code))).toBe(expected)
  })

  it('does not stop the launcher when only the test file cannot be removed', () => {
    const heldProbe = {
      ...refusing('EBUSY'),
      writeFileSync: () => {},
      rmSync: () => {
        throw new Error('EBUSY')
      }
    }

    expect(dataDirProblem(dir, heldProbe)).toBeNull()
  })
})

describe('the message of a launcher that cannot start', () => {
  it('names the folder, in the language of the system', () => {
    expect(startupProblemText('not_writable', 'fr-CA', '/x/jeu').message).toContain('/x/jeu')
    expect(startupProblemText('disk_full', 'de', '/x').title).toBe(messages.en.title)
  })

  it('has the same texts in English and French', () => {
    expect(Object.keys(messages.fr)).toEqual(Object.keys(messages.en))
  })

  it('is shown once Electron is ready, then the launcher quits', () => {
    const file = path.join(dir, 'a-file')
    fs.writeFileSync(file, '')
    vi.spyOn(process, 'on').mockReturnValue(process)

    stopOnDataDirProblem(path.join(file, 'game'))
    expect(m.showErrorBox).not.toHaveBeenCalled()
    m.onReady()

    expect(m.showErrorBox).toHaveBeenCalledWith(messages.fr.title, expect.stringContaining(file))
    expect(m.exit).toHaveBeenCalledWith(1)
  })
})
