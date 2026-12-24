import fs from 'fs'
import path from 'path'

// Minecraft 1.21.1 upgrades an options file without version as if it came from a very old release.
const DATA_VERSION = 3955
const GAME_LANGS = { fr: 'fr_fr' }

/**
 * Makes the first start of the game use the launcher language. Minecraft always starts in English
 * and writes options.txt itself afterwards: the player's own choice is never touched.
 * @param {string} gameDir
 * @param {string} launcherLang
 * @returns {boolean} true when the file was written
 */
export function seedGameLanguage(gameDir, launcherLang) {
  const gameLang = GAME_LANGS[launcherLang]
  if (!gameLang) return false
  try {
    fs.writeFileSync(
      path.join(gameDir, 'options.txt'),
      `version:${DATA_VERSION}\nlang:${gameLang}\n`,
      { flag: 'wx' }
    )
    return true
  } catch (error) {
    if (error.code === 'EEXIST') return false
    throw error
  }
}
