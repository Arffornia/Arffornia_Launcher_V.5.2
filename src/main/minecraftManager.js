import { Client } from 'minecraft-launcher-core'
import { downloadNeoforge } from './neoforgeDownloader'
import { NexusJava, JavaType, JavaVersionInfo } from '@arffornia/nexus_java'

import { launcherSettings } from './launcherSettings'
import { launchMSAuth } from './msAuthManager'
import { getArchType, getOsType } from './utils'
import { addNotification, logger, getMainWindow } from '.'
import { handle } from './ipc'
import { createRedactor, authorizationSecrets } from './redact'
import { computeMemoryOptions, isLowMemoryPc } from './memory'
import { PACK_CACHE_FILE, peekPack, syncPack } from './packSync'
import { isProgramRunning } from './runningProgram'
import { isServerClosed } from './serverClosed'
import { readInstallState } from './installState'
import { fullInstallGb, missingDiskGb, writeFailureMessageKey } from './diskSpace'
import { FAILURE_MESSAGE_KEYS, describeNetworkError, withNetRetry } from './netRetry'
import { applyEnvironmentServerList } from './serverList'
import { saver } from './ipcHandlers/nexusSaverHandler'
import { seedGameLanguage } from './gameLanguage'
import { openLaunchSplash } from './launchSplash'
import { keepsLauncherOpen, minimizeForGame, restoreAfterGame } from './launcherWindow'
import {
  authorizationNeedsRefresh,
  collectCrashFiles,
  detectCrash,
  fetchWebsiteToken,
  listCrashReports,
  saysJavaRefusedMemory,
  sendCrashReport,
  wasStoppedForMemory
} from './crashReport'
import { buildVersion } from '../shared/channel'
import { COMFORTABLE_RAM_GB } from '../shared/defaults'
import { app } from 'electron'
import currentUser from './user'
import fs from 'fs'
import os from 'os'
import path from 'path'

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
let isGameStarting = false
let isRepairing = false
// The last crash, kept until the player sends or ignores it. Holds the launch's Minecraft token.
let pendingCrash = null

const JAVA_API_URL = 'https://api.azul.com/metadata/v1/zulu/packages/'
const RETRY_ACTION = { action: 'retry_launch' }
const RETRY_INSTALL_ACTION = { action: 'retry_install' }

/**
 * @param {boolean} isRunning
 * @param {boolean} [isStarting] true until the game itself starts
 * @param {boolean} [isInstalling] true when the game will not start at the end
 */
function updateGameState(isRunning, isStarting = false, isInstalling = false) {
  if (isGameRunning === isRunning && isGameStarting === isStarting) return

  isGameRunning = isRunning
  isGameStarting = isStarting

  const mainWindow = getMainWindow()
  if (mainWindow && mainWindow.webContents) {
    mainWindow.webContents.send('gameRunningState', {
      isRunning,
      isStarting,
      isInstalling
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
  handle('get-install-state', () =>
    readInstallState({
      settings: launcherSettings,
      isJavaInstalled: () => createNexusJava().isJavaInstalled(),
      logger
    })
  )
  handle('send-crash-report', (_event, comment) => submitPendingCrash(comment))
  handle('dismiss-crash-report', () => {
    pendingCrash = null
  })
}

/**
 * Called when the game process exits. Says so when the PC ran out of memory, and offers to send a
 * report when the game crashed.
 * @param {number | null} exitCode
 * @param {{ authToken: any, before: string[], redact: (text: string) => string, signal?: string | null, javaRefusedMemory?: boolean, heapGb?: number }} launch
 */
export function handleGameExit(
  exitCode,
  { authToken, before, redact, signal = null, javaRefusedMemory = false, heapGb = 0 }
) {
  const crash = detectCrash({ exitCode, gameDir: launcherSettings.GAME_DIR, before })
  const hasCrashReport = crash.crashReportPath !== null
  if (wasStoppedForMemory({ exitCode, signal, javaRefusedMemory, hasCrashReport })) {
    logger.warn(`Game stopped for lack of memory (exit code ${exitCode}, signal ${signal}).`)
    if (heapGb > COMFORTABLE_RAM_GB) {
      addNotification('notifications.game_stopped_for_memory', 'error', { amount: heapGb })
    } else {
      addNotification('notifications.game_stopped_for_memory_low', 'error')
    }
  }
  if (!crash.crashed) return
  logger.warn(
    `Game crashed (exit code ${crash.exitCode}, crash report: ${crash.crashReportPath ? 'yes' : 'no'}).`
  )
  // Read now: the next launch rewrites latest.log.
  const files = collectCrashFiles({
    gameDir: launcherSettings.GAME_DIR,
    crashReportPath: crash.crashReportPath,
    redact,
    home: os.homedir()
  })
  pendingCrash = {
    authToken,
    environment: launcherSettings.ENVIRONMENT,
    report: {
      environment: launcherSettings.ENVIRONMENT.id,
      launcher_version: launcherVersion(),
      exit_code: crash.exitCode,
      ...files
    }
  }
  getMainWindow()?.webContents?.send('crashDetected', {
    exitCode: crash.exitCode,
    hasCrashReport
  })
}

/** The version compiled into the build, else the packaged app version. */
export function launcherVersion() {
  return buildVersion() || app?.getVersion?.() || null
}

/**
 * The launch's Minecraft authorization, refreshed through the saved Microsoft session when it is
 * expired or about to expire (a game session can outlive the 23 h token).
 * @param {any} authorization
 */
async function currentAuthorization(authorization) {
  if (!authorizationNeedsRefresh(authorization)) return authorization
  logger.info('Minecraft token expired or about to expire: refreshing it for the crash report.')
  return (await launchMSAuth(false)) ?? authorization
}

/**
 * Sends the pending crash to the website of its environment. Never throws.
 * @param {unknown} comment
 * @returns {Promise<boolean>}
 */
export async function submitPendingCrash(comment) {
  const crash = pendingCrash
  if (!crash) return false
  pendingCrash = null
  const text = typeof comment === 'string' ? comment.trim().slice(0, 2000) : ''
  const result = await sendCrashReport({
    apiBase: crash.environment.api,
    getToken: async () => {
      const authorization = await currentAuthorization(crash.authToken)
      return fetchWebsiteToken(crash.environment.api, authorization?.access_token)
    },
    report: { ...crash.report, comment: text || null }
  })
  if (result.ok) {
    logger.info(`Crash report sent (#${result.id}).`)
    addNotification('notifications.crash_report_sent', 'msg')
  } else {
    logger.warn(`Crash report not sent: ${result.status ? `HTTP ${result.status}` : result.error}`)
    addNotification('notifications.crash_report_failed', 'error')
  }
  return result.ok
}

function createNexusJava() {
  return new NexusJava(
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
}

async function installJava(onRetry) {
  const nexusJava = createNexusJava()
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
  return nexusJava
}

// Written by MCLC (patched) once every asset is verified: the last step of an install.
const INSTALLED_STAMP = path.join(
  'assets',
  'indexes',
  `${launcherSettings.GAME_VERSION}.verified.json`
)

async function missingInstallGb() {
  if (fs.existsSync(path.join(launcherSettings.GAME_DIR, INSTALLED_STAMP))) return 0
  const dirs = [launcherSettings.GAME_DIR, launcherSettings.JAVA_DIR]
  // Room for the biggest pack is room for any: only a nearly full disk needs to know which one.
  if (missingDiskGb(dirs) === 0) return 0
  const pack = await peekPack({
    configUrl: launcherSettings.PACK_CONFIG_URL,
    environmentId: launcherSettings.ENVIRONMENT.id
  })
  return missingDiskGb(dirs, { neededGb: fullInstallGb(pack) })
}

function syncGamePack(onRetry) {
  progressManager.updateStep(StepName.FETCHING_MODS, 0.1)
  return syncPack({
    gameDir: launcherSettings.GAME_DIR,
    configUrl: launcherSettings.PACK_CONFIG_URL,
    environmentId: launcherSettings.ENVIRONMENT.id,
    callback: handleNexusModsCallback,
    logger,
    onRetry,
    onFetched: () => progressManager.updateStep(StepName.FETCHING_MODS, 1),
    onPlayerModsRemoved: (fileNames) =>
      addNotification(
        'notifications.player_mods_removed',
        'msg',
        { files: fileNames.join(', ') },
        { sticky: true }
      )
  })
}

// MCLC only checks that these exist before reusing them; the player's files (worlds, options,
// screenshots) are never in them. It hash-checks the libraries at every launch, and the assets only
// when INSTALLED_STAMP is absent.
export const REINSTALLED_GAME_DIRS = Object.freeze(['versions', 'natives', 'forge'])

/**
 * "Repair the installation" (Settings): downloads Java and the NeoForge installer again, drops the
 * Minecraft and NeoForge installs MCLC would reuse unchecked, and syncs the pack from scratch.
 * @returns {Promise<{ ok: boolean, reason?: 'game_running' | 'busy' }>}
 */
export async function repairInstallation() {
  if (isGameRunning) return { ok: false, reason: 'game_running' }
  if (isRepairing) return { ok: false, reason: 'busy' }
  if (isProgramRunning(createNexusJava().getJavaPath())) {
    return { ok: false, reason: 'game_running' }
  }
  isRepairing = true
  progressManager.reset()
  const onRetry = (info) => progressManager.setRetry(info)
  try {
    logger.info('Repairing the installation.')
    for (const dir of REINSTALLED_GAME_DIRS) {
      fs.rmSync(path.join(launcherSettings.GAME_DIR, dir), { recursive: true, force: true })
    }
    fs.rmSync(path.join(launcherSettings.GAME_DIR, PACK_CACHE_FILE), { force: true })
    fs.rmSync(path.join(launcherSettings.GAME_DIR, INSTALLED_STAMP), { force: true })
    fs.rmSync(launcherSettings.JAVA_DIR, { recursive: true, force: true })

    await installJava(onRetry)
    await downloadNeoforge(
      launcherSettings.GAME_DIR,
      launcherSettings.MOD_LOADER_VERSION,
      true,
      handleNexusModLoaderCallback,
      { onRetry }
    )
    const pack = await syncGamePack(onRetry)
    if (pack.failures.length > 0 || pack.source === 'cache') {
      throw new Error(`pack sync left ${pack.failures.length} file(s) unverified`, {
        cause: pack.failures[0]?.error
      })
    }
    logger.info('Installation repaired.')
    addNotification('notifications.repair_done', 'msg')
    return { ok: true }
  } catch (err) {
    logger.error(`Repair failed: ${err}`)
    addNotification(writeFailureMessageKey(err) ?? 'notifications.repair_failed', 'error')
    return { ok: false }
  } finally {
    isRepairing = false
    progressManager.reset()
  }
}

/**
 * Installs or updates everything the game needs, then starts it. The game stays off when the server
 * has closed in the meantime.
 * @param {{ installOnly?: boolean }} [options] `installOnly` never starts the game
 */
export async function launchMC({ installOnly = false } = {}) {
  const launchFailedKey = installOnly
    ? 'notifications.install_failed'
    : 'notifications.launch_failed'
  const retryAction = installOnly ? RETRY_INSTALL_ACTION : RETRY_ACTION
  if (isGameStarting) {
    logger.info('Launch request ignored: the game is already starting.')
    return
  }
  if (isGameRunning) {
    addNotification('notifications.game_already_running', 'error')
    return
  }
  if (isRepairing) {
    addNotification('notifications.repair_running', 'error')
    return
  }

  progressManager.reset()
  updateGameState(true, true, installOnly)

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

    const missingGb = await missingInstallGb()
    if (missingGb > 0) {
      logger.error(`Launch aborted: ${missingGb} GB missing on the disk of the install.`)
      addNotification('notifications.disk_space_low', 'error', { size: missingGb }, retryAction)
      resetLaunchState()
      return
    }

    const launcher = new Client()

    const nexusJava = await installJava(onRetry)
    if (isProgramRunning(nexusJava.getJavaPath())) {
      logger.warn('Launch aborted: a game started by an earlier launcher is still running.')
      addNotification('notifications.game_already_running', 'error')
      resetLaunchState()
      return
    }

    const neoforgeInstallerPath = await downloadNeoforge(
      launcherSettings.GAME_DIR,
      launcherSettings.MOD_LOADER_VERSION,
      false,
      handleNexusModLoaderCallback,
      { onRetry }
    )

    const totalRamGb = os.totalmem() / 1024 / 1024 / 1024
    if (isLowMemoryPc(totalRamGb) && !installOnly) {
      addNotification('notifications.low_memory', 'msg', { total: Math.round(totalRamGb) })
    }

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
      memory: computeMemoryOptions(await saver.load('allocatedRam'), totalRamGb),
      customArgs: [`-Darffornia.launcher.version=${launcherVersion() ?? ''}`],
      overrides: {
        detached: true,
        maxSockets: MCLC_MAX_SOCKETS
      }
    }

    const pack = await syncGamePack(onRetry)
    if (pack.failures.length > 0) {
      logger.error(`Mod sync failed for ${pack.failures.length} file(s); not launching.`)
      for (const f of pack.failures.slice(0, 5)) {
        logger.error(`  [${f.stage}] ${f.name}: ${f.error}`)
      }
      const writeFailureKey = pack.failures
        .map((f) => writeFailureMessageKey(f.error))
        .find((key) => key !== null)
      if (writeFailureKey) {
        addNotification(writeFailureKey, 'error', {}, retryAction)
      } else if (pack.network) {
        notifyNetworkFailure(pack.network, retryAction)
      } else {
        addNotification(
          'notifications.mod_sync_failed',
          'error',
          { count: pack.failures.length },
          retryAction
        )
      }
      resetLaunchState()
      return
    }
    if (pack.source === 'cache' && !installOnly) {
      addNotification('notifications.mod_list_cached', 'msg', { host: pack.network.host ?? '' })
    }

    try {
      applyEnvironmentServerList(launcherSettings.GAME_DIR, launcherSettings.ENVIRONMENT, logger)
    } catch (error) {
      logger.warn(`Could not set the server list: ${error.message}`)
    }
    try {
      seedGameLanguage(launcherSettings.GAME_DIR, currentUser.getLang())
    } catch (error) {
      logger.warn(`Could not set the game language: ${error.message}`)
    }

    logger.info(
      `Starting Minecraft ${opts.version.number} (forge installer: ${opts.forge}, ` +
        `memory: ${opts.memory.min}-${opts.memory.max})`
    )

    const redact = createRedactor(authorizationSecrets(authToken))
    launcher.on('debug', (e) => logger.debug(redact(e)))
    let javaRefusedMemory = false
    launcher.on('data', (e) => {
      javaRefusedMemory ||= saysJavaRefusedMemory(e)
      logger.info(redact(e))
    })
    let launchError = null
    launcher.on('launch-error', (e) => (launchError = e))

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

    const crashReportsBefore = listCrashReports(launcherSettings.GAME_DIR)
    // MCLC also emits 'close' when Java cannot start; that is a launch failure, not a crash.
    let gameSpawned = false
    let gameProcess = null
    const keepOpen = keepsLauncherOpen(await saver.load('keepLauncherOpen'))
    let minimizedForGame = false
    launcher.on('close', (exitCode) => {
      updateGameState(false)
      if (minimizedForGame) restoreAfterGame(getMainWindow())
      logger.info(`Game closed (exit code ${exitCode}).`)
      if (!gameSpawned) return
      try {
        handleGameExit(exitCode, {
          authToken,
          before: crashReportsBefore,
          redact,
          // MCLC only passes the exit code on.
          signal: gameProcess?.signalCode,
          javaRefusedMemory,
          heapGb: parseInt(opts.memory.max, 10)
        })
      } catch (error) {
        logger.error(`Crash detection failed: ${error.message}`)
      }
    })

    // MCLC calls startMinecraft right before it spawns Java, after its own asset check, which can take
    // minutes on a first install and would otherwise eat the splash timeout.
    const spawnGame = launcher.startMinecraft.bind(launcher)
    let isGameHeldBack = false
    launcher.startMinecraft = async (launchArguments) => {
      if (installOnly || (await isServerClosed(launcherSettings.ENVIRONMENT.server, { logger }))) {
        isGameHeldBack = true
        return null
      }
      gameSpawned = true
      updateGameState(true)
      endMclcPhase()
      logger.info(`MCLC preparation before Java start: ${Date.now() - mclcStartedAt} ms`)
      splash = openLaunchSplash({
        locale: currentUser.getLang(),
        gameVersion: launcherSettings.GAME_VERSION,
        loaderVersion: launcherSettings.MOD_LOADER_VERSION
      })
      splash.watch(launcher)
      if (!keepOpen) minimizedForGame = minimizeForGame(getMainWindow())
      return spawnGame(launchArguments)
    }

    // MCLC resolves null (often without a 'close' event) when it cannot start the game.
    gameProcess = await withNetRetry(
      async () => {
        launchError = null
        const started = await launcher.launch(opts)
        if (!started && launchError) throw launchError
        return started
      },
      { logger, onRetry }
    )
    if (isGameHeldBack) {
      logger.info('Everything is installed; the game was not started.')
      if (!installOnly) addNotification('notifications.server_closed_before_start', 'msg')
      resetLaunchState()
      return
    }
    if (!gameProcess) {
      splash?.hide('launch error')
      logger.error('LaunchMC error: Minecraft could not be started (see the [MCLC] lines above).')
      addNotification(launchFailedKey, 'error', {}, retryAction)
      resetLaunchState()
    }
  } catch (err) {
    splash?.hide('launch error')
    logger.error('LaunchMC error: ' + err)
    const writeFailureKey = writeFailureMessageKey(err)
    if (writeFailureKey) {
      addNotification(writeFailureKey, 'error', {}, retryAction)
    } else if (!notifyNetworkFailure(err, retryAction)) {
      addNotification(launchFailedKey, 'error', {}, retryAction)
    }
    resetLaunchState()
  }
}

/**
 * Tells the player which host could not be reached and offers a retry. Never shows the errno.
 * @param {unknown | { kind: string, host: string | null }} failure an error, or an already
 *   described network failure
 * @param {{ action: string }} [retryAction]
 * @returns {boolean} false when `failure` is not a network failure
 */
export function notifyNetworkFailure(failure, retryAction = RETRY_ACTION) {
  const { kind, host } =
    failure && Object.hasOwn(FAILURE_MESSAGE_KEYS, failure.kind) && 'host' in failure
      ? failure
      : describeNetworkError(failure, failure?.requestUrl)
  if (!kind) return false
  if (host) {
    addNotification(FAILURE_MESSAGE_KEYS[kind], 'error', { host }, retryAction)
  } else {
    addNotification('notifications.network_failed_unknown_host', 'error', {}, retryAction)
  }
  return true
}

function resetLaunchState() {
  progressManager.reset()
  updateGameState(false)
}
