import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { seedGameLanguage } from '../../src/main/gameLanguage'

let dir
const options = () => path.join(dir, 'options.txt')
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-lang-'))
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

describe('seedGameLanguage', () => {
  it('starts the first game in French when the launcher is in French', () => {
    seedGameLanguage(dir, 'fr')

    expect(fs.readFileSync(options(), 'utf8')).toBe('version:3955\nlang:fr_fr\n')
  })

  it('never changes the options of a player who already started the game', () => {
    fs.writeFileSync(options(), 'lang:en_us\n')

    seedGameLanguage(dir, 'fr')

    expect(fs.readFileSync(options(), 'utf8')).toBe('lang:en_us\n')
  })

  it('leaves English, the default of the game, to the game', () => {
    seedGameLanguage(dir, 'en')

    expect(fs.existsSync(options())).toBe(false)
  })
})
