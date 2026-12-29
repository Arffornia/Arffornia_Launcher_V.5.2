import { logger } from '.'
import { handle } from './ipc'
import { saver } from './ipcHandlers/nexusSaverHandler'
import { DEFAULT_INTERFACE_SIZE, nextInterfaceSize, toInterfaceSize } from '../shared/interfaceSize'

const SETTING = 'interfaceSize'
// The window the launcher was drawn for, which is also the size it opens at.
const DESIGN = { width: 1100, height: 720 }
// A window twice as large does not need letters twice as large: the rest goes to the content.
const GROWTH = 0.7
const MAX_WINDOW_SCALE = 2
// Under this page size (CSS px) the home page and the top bar no longer fit.
const MIN_PAGE = { width: 760, height: 500 }
const STEP = 0.05

const roundToStep = (value) => Math.round(value / STEP) * STEP

/**
 * Zoom of the page for a window size and the player's choice.
 * @param {{ width: number, height: number }} content size of the window, in screen points
 * @param {number} size percent, one of INTERFACE_SIZES
 */
export function interfaceZoom({ width, height }, size) {
  const ratio = Math.min(width / DESIGN.width, height / DESIGN.height)
  const windowScale = Math.min(MAX_WINDOW_SCALE, 1 + GROWTH * Math.max(0, ratio - 1))
  const fits = Math.max(1, Math.min(width / MIN_PAGE.width, height / MIN_PAGE.height))
  return Number(Math.min(roundToStep((windowScale * size) / 100), fits).toFixed(2))
}

let currentSize = DEFAULT_INTERFACE_SIZE
let zoomedWindow = null

function applyZoom() {
  if (!zoomedWindow || zoomedWindow.isDestroyed()) return
  const [width, height] = zoomedWindow.getContentSize()
  const zoom = interfaceZoom({ width, height }, currentSize)
  if (Math.abs(zoomedWindow.webContents.getZoomFactor() - zoom) > 0.001) {
    zoomedWindow.webContents.setZoomFactor(zoom)
  }
}

async function changeSize(size) {
  currentSize = toInterfaceSize(size)
  applyZoom()
  zoomedWindow?.webContents.send('interfaceSize', currentSize)
  await saver.save(SETTING, currentSize)
  return currentSize
}

export const interfaceSizeShortcuts = {
  larger: () => changeFromKeyboard(nextInterfaceSize(currentSize, 1)),
  smaller: () => changeFromKeyboard(nextInterfaceSize(currentSize, -1)),
  reset: () => changeFromKeyboard(DEFAULT_INTERFACE_SIZE)
}

function changeFromKeyboard(size) {
  changeSize(size).catch((error) => logger.error(`Could not save the interface size: ${error}`))
}

/**
 * Keeps the page's zoom in step with the window. Resolves once the saved size is known, so the
 * window can wait for it before it shows.
 * @param {import('electron').BrowserWindow} win
 */
export async function followWindowSize(win) {
  zoomedWindow = win
  win.on('resize', applyZoom)
  win.webContents.on('dom-ready', applyZoom)
  try {
    currentSize = toInterfaceSize(await saver.load(SETTING))
  } catch (error) {
    logger.warn(`Could not read the interface size: ${error}`)
  }
  applyZoom()
}

export function registerInterfaceSizeHandlers() {
  handle('get-interface-size', () => currentSize)
  handle('set-interface-size', (event, size) => {
    if (toInterfaceSize(size) !== size) throw new Error('Unknown interface size')
    return changeSize(size)
  })
}
