import fs from 'fs'

/**
 * True while a process runs `executable`. The game outlives the launcher, and only the game uses the
 * launcher's Java, so a reopened launcher learns this way that a game is still open. Windows (EBUSY)
 * and Linux (ETXTBSY) refuse to open a running program for writing; unlike a saved process id, this
 * is never stale. macOS allows it: always false there.
 * @param {string} executable
 */
export function isProgramRunning(executable) {
  try {
    fs.closeSync(fs.openSync(executable, 'r+'))
    return false
  } catch (error) {
    return error.code === 'EBUSY' || error.code === 'ETXTBSY'
  }
}
