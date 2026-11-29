import { secretStore, saverKeys } from './ipcHandlers/nexusSaverHandler'

import { Auth } from 'msmc'
import currentUser from './user'
import { addNotification, logger } from '.'
import { describeNetworkError, withNetRetry } from './netRetry'

const MS_TOKEN_URL = 'https://login.live.com/oauth20_token.srf'

/**
 * @param {boolean} [reAsk] open the Microsoft window when no session is saved
 * @param {{ onRetry?: Function, throwOnNetworkError?: boolean, delaysMs?: number[], sleep?: Function }} [options]
 *   With `throwOnNetworkError`, a refresh that still fails on the network after the retries is
 *   thrown to the caller (the launch shows its own message) instead of a "login failed" toast.
 */
export async function launchMSAuth(reAsk = false, options = {}) {
  const { throwOnNetworkError = false, ...retryOptions } = options
  try {
    // Init vars:
    const authManager = new Auth('select_account')
    var xboxManager = null
    let token = null

    // Try to connect using refresh token
    const refreshToken = await secretStore.get(saverKeys.REFRESH_TOKEN)

    if (refreshToken != null && refreshToken != '') {
      // The whole refresh is retried: a Microsoft refresh token stays valid after one use, and
      // the rotated one is only saved once the Minecraft token is obtained.
      ;({ xboxManager, token } = await withNetRetry(
        async () => {
          const manager = await authManager.refresh(refreshToken)
          return { xboxManager: manager, token: await manager.getMinecraft() }
        },
        { url: MS_TOKEN_URL, logger, ...retryOptions }
      ))
    } else if (reAsk == true) {
      // Auth from MS credentials
      xboxManager = await authManager.launch('electron')
    }

    if (xboxManager == null) {
      return null
    }

    // Save the new refresh token:
    await secretStore.set(saverKeys.REFRESH_TOKEN, xboxManager.save())

    // Get token for mc auth
    token ??= await xboxManager.getMinecraft()

    currentUser.setName(token.mclc().name)
    currentUser.setIsAuth(true)

    return token.mclc()
  } catch (err) {
    const network = describeNetworkError(err, MS_TOKEN_URL)
    logger.error(
      `Error in MS auth: ${network.kind ? `network ${network.kind} on ${network.host}` : err}`
    )
    if (network.kind && throwOnNetworkError) throw err
    addNotification('notifications.login_failed', 'error')
  }
}

export function logoutMSAuth() {
  currentUser.setIsAuth(false)
  secretStore.delete(saverKeys.REFRESH_TOKEN)
}
