import { handle } from '../ipc'

import { launchMC, registerGameStateHandlers, repairInstallation } from '../minecraftManager'
import { logoutMSAuth, launchMSAuth } from '../msAuthManager'

export function registerGameManagerHandlers() {
  registerGameStateHandlers()

  // Launch the Microsoft login window, then launch the game
  handle('launch-mc', async () => {
    await launchMC()
  })

  handle('install-game', () => launchMC({ installOnly: true }))

  handle('repair-installation', () => repairInstallation())

  handle('login-ms', async () => {
    return (await launchMSAuth(true)) != null
  })

  handle('login-ms-no-re-ask', async () => {
    return (await launchMSAuth()) != null
  })

  handle('logout-ms', () => {
    logoutMSAuth()
  })
}
