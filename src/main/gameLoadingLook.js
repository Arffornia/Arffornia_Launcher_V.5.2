import fs from 'fs'
import path from 'path'

// What the game's loading window reads before Minecraft starts (Arffornia_Mods, earlywindow/: EarlyOptions,
// EarlyStrings and MotdCache). The splash reads the same files, so that both windows show the same screen.
export const PLACES = ['line', 'beehive', 'mill', 'cave']
const MAX_LINE_LENGTH = 120

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    // Not there before the first start of the game.
    return ''
  }
}

function placeOf(toml) {
  const section = toml.split(/^\s*\[title\]\s*$/m)[1]?.split(/^\s*\[/m)[0] ?? ''
  const place = section.match(/^\s*place\s*=\s*"(\w+)"/m)?.[1].toLowerCase()
  return PLACES.includes(place) ? place : PLACES[0]
}

/** The line of the day as the title menu last saw it: yesterday's is out of date. */
function lineOfTheDay(gameDir, lang, now) {
  const file = path.join(gameDir, 'arffornia', `motd.${lang}.txt`)
  try {
    if (fs.statSync(file).mtime.toDateString() !== now.toDateString()) return ''
  } catch {
    return ''
  }
  return readText(file).trim().slice(0, MAX_LINE_LENGTH)
}

/**
 * @param {string} gameDir
 * @param {Date} [now]
 * @returns {{ lang: 'en' | 'fr', still: boolean, place: string, line: string }} `still`: the player turned movement
 * off, the window then frames the place differently; `line` is empty when the tagline takes its place
 */
export function readGameLoadingLook(gameDir, now = new Date()) {
  const options = readText(path.join(gameDir, 'options.txt'))
  const option = (key) => options.match(new RegExp(`^${key}:(.*)$`, 'm'))?.[1].trim()
  const lang = option('lang')?.toLowerCase() === 'fr_fr' ? 'fr' : 'en'
  return {
    lang,
    still: Number(option('panoramaScrollSpeed') || 1) === 0,
    place: placeOf(readText(path.join(gameDir, 'config', 'arffornia-client.toml'))),
    line: option('hideSplashTexts') === 'true' ? '' : lineOfTheDay(gameDir, lang, now)
  }
}
