import { Menu, app } from 'electron'
import { interfaceSizeShortcuts } from './interfaceSize'

/**
 * What a key press asks of the window, or null when the page handles it.
 * `key` follows the layout (on AZERTY "-" is an unshifted key and "0" a shifted one), so zero is
 * also read from the position of the key.
 * @param {{ type: string, key: string, code: string, control?: boolean, meta?: boolean, alt?: boolean, shift?: boolean }} input
 * @param {NodeJS.Platform} [platform]
 * @returns {'larger' | 'smaller' | 'reset' | 'fullscreen' | 'quit' | 'block' | null}
 */
export function windowShortcut(input, platform = process.platform) {
  if (input.type !== 'keyDown') return null
  if (input.key === 'F11') return platform === 'darwin' ? null : 'fullscreen'
  if (input.key === 'F5') return 'block'
  const command = platform === 'darwin' ? input.meta : input.control
  if (!command || input.alt) return null
  if (input.key === '+' || input.key === '=') return 'larger'
  if (input.key === '-') return 'smaller'
  if (input.key === '0' || input.code === 'Digit0' || input.code === 'Numpad0') return 'reset'
  const letter = input.key.toLowerCase()
  if (letter === 'r' || letter === 'p') return 'block'
  if (letter === 'q' && platform === 'linux') return 'quit'
  return null
}

/** @param {import('electron').BrowserWindow} win */
export function handleWindowShortcuts(win) {
  win.webContents.on('before-input-event', (event, input) => {
    const action = windowShortcut(input)
    if (!action) return
    event.preventDefault()
    if (action === 'fullscreen') win.setFullScreen(!win.isFullScreen())
    else if (action === 'quit') app.quit()
    else interfaceSizeShortcuts[action]?.()
  })
}

/**
 * Electron's default menu is hidden in a frameless window but its shortcuts work: reload, close,
 * developer tools. macOS needs it for copy and paste.
 */
export function removeBrowserMenu() {
  if (process.platform !== 'darwin') Menu.setApplicationMenu(null)
}
