import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readGameLoadingLook } from '../../src/main/gameLoadingLook.js'

let gameDir
beforeEach(() => {
  gameDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-look-'))
})
afterEach(() => {
  fs.rmSync(gameDir, { recursive: true, force: true })
})

function write(file, text) {
  const target = path.join(gameDir, file)
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, text)
  return target
}

describe('look of the game loading window', () => {
  it('is the first place, in English, with the tagline before the first start of the game', () => {
    expect(readGameLoadingLook(gameDir)).toEqual({
      lang: 'en',
      still: false,
      place: 'line',
      line: ''
    })
  })

  it("follows the player's place, language and line of the day", () => {
    write('options.txt', 'version:3955\nlang:fr_fr\n')
    write('config/arffornia-client.toml', '[title]\n\t#The place\n\tplace = "BEEHIVE"\n')
    write('arffornia/motd.en.txt', 'Bring snacks.\n')
    write('arffornia/motd.fr.txt', 'Pas de chrono.\n')

    expect(readGameLoadingLook(gameDir)).toEqual({
      lang: 'fr',
      still: false,
      place: 'beehive',
      line: 'Pas de chrono.'
    })
  })

  it('is still, and in English for a language the game window has no texts in', () => {
    write('options.txt', 'lang:fr_ca\npanoramaScrollSpeed:0.0\n')

    expect(readGameLoadingLook(gameDir)).toMatchObject({ lang: 'en', still: true })
  })

  it('leaves out a line written on another day', () => {
    const file = write('arffornia/motd.en.txt', 'Bring snacks.')
    fs.utimesSync(file, new Date(2026, 0, 1), new Date(2026, 0, 1))

    expect(readGameLoadingLook(gameDir).line).toBe('')
  })

  it('leaves out the line for a player who hides splash texts', () => {
    write('options.txt', 'hideSplashTexts:true\n')
    write('arffornia/motd.en.txt', 'Bring snacks.')

    expect(readGameLoadingLook(gameDir).line).toBe('')
  })

  it.each([
    ['of another section', '[title]\nslideshow = true\n[rocket]\nplace = "MILL"\n'],
    ['that is unknown', '[title]\nplace = "../../x"\n']
  ])('does not take a place %s', (_, toml) => {
    write('config/arffornia-client.toml', toml)

    expect(readGameLoadingLook(gameDir).place).toBe('line')
  })
})
