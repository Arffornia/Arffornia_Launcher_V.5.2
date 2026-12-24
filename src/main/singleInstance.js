import { app } from 'electron'

// Must stay the first import of src/main/index.js: a second launcher has to stop before it moves
// folders or opens the log and the settings file of the first one. The lock belongs to the Electron
// userData folder, so the beta and the stable launcher can still run side by side.
export const isFirstInstance = app.requestSingleInstanceLock()
if (!isFirstInstance) app.exit(0)

/**
 * A second double-click on the launcher brings the open one to the front.
 * @param {() => import('electron').BrowserWindow | undefined} getWindow
 */
export function showWindowOnSecondStart(getWindow) {
  app.on('second-instance', () => {
    const win = getWindow()
    if (!win || win.isDestroyed()) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })
}
