import fs from 'fs'
import path from 'path'
import { app, dialog } from 'electron'
import { isDiskFull } from './diskSpace'
import { launcherSettings } from './launcherSettings'
import messages from '../shared/startupProblem.json'

// Imported by src/main/index.js before the modules that open files in GAME_DIR at import: without a
// usable folder they throw, and the player gets a stack trace on Windows, nothing at all on Linux.

const PROBE_BYTES = 4096

/**
 * @param {string} dir
 * @returns {'disk_full' | 'not_writable' | null}
 */
export function dataDirProblem(dir, fsImpl = fs) {
  const probe = path.join(dir, '.write-test')
  try {
    fsImpl.mkdirSync(dir, { recursive: true })
    fsImpl.writeFileSync(probe, Buffer.alloc(PROBE_BYTES))
    return null
  } catch (error) {
    return isDiskFull(error) ? 'disk_full' : 'not_writable'
  } finally {
    try {
      fsImpl.rmSync(probe, { force: true })
    } catch {
      // Held by an antivirus, or the folder is refused: the next start writes over it.
    }
  }
}

export function startupProblemText(problem, locale, folder) {
  const texts = String(locale).startsWith('fr') ? messages.fr : messages.en
  return { title: texts.title, message: texts[problem].replace('{folder}', folder) }
}

/** Tells the player why the launcher cannot start, then quits. */
export function stopOnDataDirProblem(dir = launcherSettings.GAME_DIR) {
  const problem = dataDirProblem(dir)
  if (!problem) return
  // The imports that follow throw for the same reason. Electron shows no dialog on Linux before it
  // is ready, so the process has to outlive them.
  process.on('uncaughtException', (error) => console.error(error))
  app.whenReady().then(() => {
    const { title, message } = startupProblemText(problem, app.getLocale(), dir)
    dialog.showErrorBox(title, message)
    app.exit(1)
  })
}

stopOnDataDirProblem()
