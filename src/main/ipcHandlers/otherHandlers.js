import { app, shell } from 'electron'
import { handle } from '../ipc'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { launcherSettings } from '../launcherSettings'
import { maxAllocatableRamGb } from '../memory'
import { writeEnvironment } from '../environment'
import { gameIsRunning } from '../minecraftManager'
import { fetchServerSplash } from '../serverMotd'
import { waitForSaves } from '../quitAfterSaves'
import { secretStore } from './nexusSaverHandler'

export function registerOtherHandlers() {
  handle('get-total-ram', () => {
    return Math.floor(os.totalmem() / 1024 / 1024 / 1024)
  })

  handle('get-max-allocatable-ram', () => {
    return maxAllocatableRamGb(os.totalmem() / 1024 / 1024 / 1024)
  })

  handle('open-local-game-file', () => shell.openPath(launcherSettings.GAME_DIR))
  handle('open-logs-folder', () => openGameSubfolder('logs'))
  handle('open-crash-reports-folder', () => openGameSubfolder('crash-reports'))

  handle('get-server-splash', () => fetchServerSplash(launcherSettings.ENVIRONMENT.server))

  handle('get-environment', () => ({ ...launcherSettings.ENVIRONMENT }))

  // Folders, endpoints, logger and settings file are bound at start-up: a change restarts the launcher.
  handle('set-environment', async (event, id) => {
    if (gameIsRunning()) throw new Error('Cannot change the environment while the game is running')
    if (writeEnvironment(id) === launcherSettings.ENVIRONMENT.id) return
    // app.exit() skips the events that quitAfterSaves waits on.
    await waitForSaves(secretStore)
    app.relaunch()
    app.exit(0)
  })
}

// The game creates these folders on its first run or first crash; open them even before that.
function openGameSubfolder(name) {
  const dir = path.join(launcherSettings.GAME_DIR, name)
  fs.mkdirSync(dir, { recursive: true })
  return shell.openPath(dir)
}
