import fs from 'fs'
import path from 'path'

export const SETTINGS_FILE = 'launcherOptions.json'

function isDamaged(text) {
  try {
    const settings = JSON.parse(text)
    return !settings || typeof settings !== 'object' || Array.isArray(settings)
  } catch {
    return true
  }
}

/**
 * Nexus_Saver rewrites the settings file in place: a full disk or a power cut in the middle leaves it
 * empty or cut, and every later read throws. That blocked the sign-in for good, so a damaged file
 * starts again from the default settings (and a new sign-in).
 * @param {{ save: Function, load: Function, delete: Function }} saver
 * @param {{ dir: string, warn: (message: string) => void }} options
 */
export function withSettingsRepair(saver, { dir, warn }) {
  const file = path.join(dir, SETTINGS_FILE)
  const repaired =
    (operation) =>
    async (...args) => {
      if (isDamaged(fs.readFileSync(file, 'utf8'))) {
        warn('The settings file was damaged: starting again from the default settings.')
        fs.writeFileSync(file, '{}')
      }
      return operation(...args)
    }
  return {
    save: repaired((key, value) => saver.save(key, value)),
    load: repaired((key) => saver.load(key)),
    delete: repaired((key) => saver.delete(key))
  }
}
