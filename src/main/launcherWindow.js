// "Keep the launcher open while playing" (renderer setting keepLauncherOpen). Off: the launcher
// window is minimized when the game starts and restored when the game exits.

import { fromFlag } from '../shared/defaults'

/**
 * Nothing saved, or anything but 'off', keeps the launcher open.
 * @param {unknown} saved
 * @returns {boolean}
 */
export const keepsLauncherOpen = (saved) => fromFlag(saved, true)

/**
 * @param {import('electron').BrowserWindow | null | undefined} win
 * @returns {boolean} true when this call minimized the window
 */
export function minimizeForGame(win) {
  if (!win || win.isDestroyed() || win.isMinimized()) return false
  win.minimize()
  return true
}

/** @param {import('electron').BrowserWindow | null | undefined} win */
export function restoreAfterGame(win) {
  if (win && !win.isDestroyed() && win.isMinimized()) win.restore()
}
