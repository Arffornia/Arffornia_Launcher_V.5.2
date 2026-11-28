import { Client } from 'minecraft-launcher-core'
import { downloadNeoforge } from './neoforgeDownloader'
import { NexusJava, JavaType, JavaVersionInfo } from '@arffornia/nexus_java'

import { launcherSettings } from './launcherSettings'
import { launchMSAuth } from './msAuthManager'
import { getArchType, getOsType } from './utils'
import { addNotification, logger, getMainWindow } from '.'
import { handle } from './ipc'
import { createRedactor, authorizationSecrets } from './redact'
import { computeMemoryOptions } from './memory'
import { syncPack } from './packSync'
import { FAILURE_MESSAGE_KEYS, describeNetworkError, withNetRetry } from './netRetry'
import { applyEnvironmentServerList } from './serverList'
import { saver } from './ipcHandlers/nexusSaverHandler'
import { openLaunchSplash } from './launchSplash'
import currentUser from './user'
import fs from 'fs'
import os from 'os'

import {
  handleJavaCallback,
  handleNexusModLoaderCallback,
  handleNexusModsCallback,
  handleMCLCEvent,
  progressManager,
  StepName
} from './progressManager'
const MCLC_MAX_SOCKETS = 16

let isGameRunning = false

const JAVA_API_URL = 'https://api.azul.com/metadata/v1/zulu/packages/'
const RETRY_ACTION = { action: 'retry_launch' }

function updateGameState(isRunning) {
  if (isGameRunning === isRunning) return

  isGameRunning = isRunning

  const mainWindow = getMainWindow()
  if (mainWindow && mainWindow.webContents) {
    mainWindow.webContents.send('gameRunningState', {
      isRunning
    })
  }
}

export function gameIsRunning() {
  return isGameRunning
}

export function registerGameStateHandlers() {
  handle('is-game-running', () => {
    return isGameRunning
  })
}

export async function launchMC() {
  if (isGameRunning) {
    addNotification('notifications.game_already_running', 'error')
    return
  }

  progressManager.reset()
  updateGameState(true)

  const onRetry = (info) => progressManager.setRetry(info)
  let splash = null
  try {
    const authToken = await launchMSAuth(true, { onRetry, throwOnNetworkError: true })
    progressManager.clearRetry()
    if (!authToken) {
      logger.warn('Launch aborted: Microsoft authentication failed or was cancelled.')
      resetLaunchState()
      return
    }

    const launcher = new Client()

    const nexusJava = new NexusJava(
      launcherSettings.JAVA_DIR,
      new JavaVersionInfo(
        launcherSettings.JAVA_VERSION,
        JavaType.JRE,
        getOsType(),
        getArchType(),
        false
      ),
      handleJavaCallback,
      true
    )

    if (!nexusJava.isJavaInstalled()) {
      await withNetRetry(
        () => {
          // Nexus_Java reuses an archive that exists, so a half-written one must not survive.
          fs.rmSync(nexusJava.getArchivePath(), { force: true })
          return nexusJava.downloadAndExtract()
        },
        { url: JAVA_API_URL, logger, onRetry }
      )
    }

    const neoforgeInstallerPath = await downloadNeoforge(
      launcherSettings.GAME_DIR,
      launcherSettings.MOD_LOADER_VERSION,
      false,
      handleNexusModLoaderCallback,
      { onRetry }
    )

    let opts = {
      clientPackage: null,
      authorization: authToken,
      root: launcherSettings.GAME_DIR,
      javaPath: nexusJava.getJavaPath(),
      version: {
        number: launcherSettings.GAME_VERSION,
        type: launcherSettings.GAME_VERSION_TYPE
      },
      forge: neoforgeInstallerPath,
      memory: computeMemoryOptions(
        await saver.load('allocatedRam'),
        os.totalmem() / 1024 / 1024 / 1024
      ),
      overrides: {
        detached: true,
        maxSockets: MCLC_MAX_SOCKETS
      }
    }

    progressManager.updateStep(StepName.FETCHING_MODS, 0.1)
    const pack = await syncPack({
      gameDir: launcherSettings.GAME_DIR,
      modListUrl: launcherSettings.JSON_MOD_LIST_URL,
      externalFilesUrl: launcherSettings.JSON_EXTERNAL_FILES_URL,
      callback: handleNexusModsCallback,
      logger,
      onRetry,
      onFetched: () => progressManager.updateStep(StepName.FETCHING_MODS, 1)
    })
    if (pack.failures.length > 0) {
      logger.error(`Mod sync failed for ${pack.failures.length} file(s); not launching.`)
      for (const f of pack.failures.slice(0, 5)) {
        logger.error(`  [${f.stage}] ${f.name}: ${f.error}`)
      }
      if (pack.network) {
        notifyNetworkFailure(pack.network)
      } else {
        addNotification(
          'notifications.mod_sync_failed',
          'error',
          { count: pack.failures.length },
          RETRY_ACTION
        )
      }
      resetLaunchState()
      return
    }
    if (pack.source === 'cache') {
      addNotification('notifications.mod_list_cached', 'msg', { host: pack.network.host ?? '' })
    }

    try {
      applyEnvironmentServerList(launcherSettings.GAME_DIR, launcherSettings.ENVIRONMENT, logger)
    } catch (error) {
      logger.warn(`Could not set the server list: ${error.message}`)
    }

    logger.info(
      `Starting Minecraft ${opts.version.number} (forge installer: ${opts.forge}, ` +
        `memory: ${opts.memory.min}-${opts.memory.max})`
    )

    const redact = createRedactor(authorizationSecrets(authToken))
    launcher.on('debug', (e) => logger.debug(redact(e)))
    launcher.on('data', (e) => logger.info(redact(e)))

    const mclcStartedAt = Date.now()
    let mclcPhase = null
    let mclcPhaseStartedAt = mclcStartedAt
    const endMclcPhase = () => {
      if (mclcPhase) {
        logger.info(`MCLC phase ${mclcPhase}: ${Date.now() - mclcPhaseStartedAt} ms`)
      }
    }

    launcher.on('progress', (e) => {
      if (e.type !== mclcPhase) {
        endMclcPhase()
        mclcPhase = e.type
        mclcPhaseStartedAt = Date.now()
      }
      handleMCLCEvent(e)
    })

    launcher.on('close', () => {
      updateGameState(false)
      logger.info('Game closed.')
    })

    // MCLC emits 'arguments' right before it spawns Java, after its own asset check, which can take
    // minutes on a first install and would otherwise eat the splash timeout.
    launcher.once('arguments', () => {
      endMclcPhase()
      logger.info(`MCLC preparation before Java start: ${Date.now() - mclcStartedAt} ms`)
      splash = openLaunchSplash({
        locale: currentUser.getLang(),
        gameVersion: launcherSettings.GAME_VERSION,
        loaderVersion: launcherSettings.MOD_LOADER_VERSION
      })
      splash.watch(launcher)
    })

    // MCLC resolves null (often without a 'close' event) when it cannot start the game.
    const gameProcess = await launcher.launch(opts)
    if (!gameProcess) {
      splash?.hide('launch error')
      logger.error('LaunchMC error: Minecraft could not be started (see the [MCLC] lines above).')
      addNotification('notifications.launch_failed', 'error', {}, RETRY_ACTION)
      resetLaunchState()
    }
  } catch (err) {
    splash?.hide('launch error')
    logger.error('LaunchMC error: ' + err)
    if (!notifyNetworkFailure(err)) {
      addNotification('notifications.launch_failed', 'error', {}, RETRY_ACTION)
    }
    resetLaunchState()
  }
}

/**
 * Tells the player which host could not be reached and offers a retry. Never shows the errno.
 * @param {unknown | { kind: string, host: string | null }} failure an error, or an already
 *   described network failure
 * @returns {boolean} false when `failure` is not a network failure
 */
export function notifyNetworkFailure(failure) {
  const { kind, host } =
    failure && Object.hasOwn(FAILURE_MESSAGE_KEYS, failure.kind) && 'host' in failure
      ? failure
      : describeNetworkError(failure, failure?.requestUrl)
  if (!kind) return false
  if (host) {
    addNotification(FAILURE_MESSAGE_KEYS[kind], 'error', { host }, RETRY_ACTION)
  } else {
    addNotification('notifications.network_failed_unknown_host', 'error', {}, RETRY_ACTION)
  }
  return true
}

function resetLaunchState() {
  progressManager.reset()
  updateGameState(false)
}
