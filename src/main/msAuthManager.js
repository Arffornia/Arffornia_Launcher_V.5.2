import { secretStore, saverKeys } from './ipcHandlers/nexusSaverHandler'

import { app } from 'electron'
import { Auth } from 'msmc'
import currentUser from './user'
import { addNotification, logger } from '.'
import { FAILURE_MESSAGE_KEYS, describeNetworkError, withNetRetry } from './netRetry'

const MS_TOKEN_URL = 'https://login.live.com/oauth20_token.srf'

// msmc error codes a player can act on. Every one of them but the closed window concerns the account
// itself: its session is forgotten, so that the next try can pick another account.
const CLOSED_WINDOW = 'error.gui.closed'
const ACCOUNT_MESSAGE_KEYS = {
  'error.auth.minecraft.profile': 'notifications.login_no_minecraft',
  'error.auth.xsts.userNotFound': 'notifications.login_no_xbox',
  'error.auth.xsts.child': 'notifications.login_child',
  'error.auth.xsts.child.SK': 'notifications.login_child'
}
const EXPIRED_SESSION = 'error.auth.microsoft'

const codeOf = (err) => (typeof err === 'string' ? err : err?.ts)

let signInWindow = null
let pendingSignIn = null

// msmc always asks Microsoft for its page in English.
function useLauncherLanguage(authManager) {
  const createLink = authManager.createLink.bind(authManager)
  authManager.createLink = (redirect) => {
    const link = new URL(createLink(redirect))
    link.searchParams.set('mkt', currentUser.getLang() === 'fr' ? 'fr-FR' : 'en-US')
    return link.href
  }
}

/** Opens Microsoft's page and waits for the player. A page that cannot load fails as a network error. */
async function askMicrosoft(authManager) {
  useLauncherLanguage(authManager)
  let loadError = null
  const onWindow = (_event, window) => {
    signInWindow = window
    window.webContents.on('did-fail-load', (_e, code, description, _url, isMainFrame) => {
      const ERR_ABORTED = -3
      if (!isMainFrame || code === ERR_ABORTED) return
      loadError = Object.assign(new Error(`Microsoft sign-in page: ${description}`), {
        code: 'ERR_NETWORK'
      })
      window.close()
    })
  }
  app.once('browser-window-created', onWindow)
  try {
    return await authManager.launch('electron')
  } catch (err) {
    throw loadError ?? err
  } finally {
    app.off('browser-window-created', onWindow)
    signInWindow = null
  }
}

/**
 * Signs in once at a time: a second click on Play brings the open Microsoft window to the front.
 * @param {boolean} [reAsk] open the Microsoft window when no session is saved
 * @param {{ onRetry?: Function, throwOnNetworkError?: boolean, delaysMs?: number[], sleep?: Function }} [options]
 *   With `throwOnNetworkError`, a refresh that still fails on the network after the retries is
 *   thrown to the caller (the launch shows its own message) instead of a "login failed" toast.
 */
export function launchMSAuth(reAsk = false, options = {}) {
  if (!reAsk) return signIn(false, options)
  signInWindow?.focus()
  pendingSignIn ??= signIn(true, options).finally(() => (pendingSignIn = null))
  return pendingSignIn
}

async function refreshSession(authManager, refreshToken, retryOptions) {
  // The whole refresh is retried: a Microsoft refresh token stays valid after one use, and
  // the rotated one is only saved once the Minecraft token is obtained.
  return withNetRetry(
    async () => {
      const xboxManager = await authManager.refresh(refreshToken)
      return { xboxManager, token: await xboxManager.getMinecraft() }
    },
    { url: MS_TOKEN_URL, logger, ...retryOptions }
  )
}

async function signIn(reAsk, options) {
  const { throwOnNetworkError = false, ...retryOptions } = options
  try {
    // Init vars:
    const authManager = new Auth('select_account')
    var xboxManager = null
    let token = null

    // Try to connect using refresh token
    const refreshToken = await secretStore.get(saverKeys.REFRESH_TOKEN)

    if (refreshToken != null && refreshToken != '') {
      try {
        ;({ xboxManager, token } = await refreshSession(authManager, refreshToken, retryOptions))
      } catch (err) {
        if (codeOf(err) !== EXPIRED_SESSION || describeNetworkError(err).kind) throw err
        logger.warn('The saved Microsoft session is no longer valid: a new sign-in is needed.')
        await secretStore.delete(saverKeys.REFRESH_TOKEN)
        if (!reAsk) {
          addNotification('notifications.login_expired', 'msg')
          return null
        }
      }
    }
    if (xboxManager == null && reAsk) {
      xboxManager = await askMicrosoft(authManager)
    }

    if (xboxManager == null) {
      return null
    }

    // Not awaited: a keyring prompt left open must not hold up the game. Quitting waits for it.
    secretStore
      .set(saverKeys.REFRESH_TOKEN, xboxManager.save())
      .catch((err) => logger.warn(`Could not save the session: ${err?.code ?? err?.name}`))

    // Get token for mc auth
    token ??= await xboxManager.getMinecraft()

    currentUser.setName(token.mclc().name)
    currentUser.setIsAuth(true)

    return token.mclc()
  } catch (err) {
    const network = describeNetworkError(err, MS_TOKEN_URL)
    const code = codeOf(err)
    logger.error(
      `Error in MS auth: ${network.kind ? `network ${network.kind} on ${network.host}` : (code ?? err)}`
    )
    if (network.kind && throwOnNetworkError) throw err
    if (network.kind) {
      addNotification(FAILURE_MESSAGE_KEYS[network.kind], 'error', { host: network.host })
    } else if (code === CLOSED_WINDOW) {
      addNotification('notifications.login_cancelled', 'msg')
    } else if (Object.hasOwn(ACCOUNT_MESSAGE_KEYS, code ?? '')) {
      await secretStore.delete(saverKeys.REFRESH_TOKEN)
      addNotification(ACCOUNT_MESSAGE_KEYS[code], 'error')
    } else {
      addNotification('notifications.login_failed', 'error')
    }
  }
}

export function logoutMSAuth() {
  currentUser.setIsAuth(false)
  secretStore.delete(saverKeys.REFRESH_TOKEN)
}
