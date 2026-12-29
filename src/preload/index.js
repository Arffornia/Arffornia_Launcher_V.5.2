import { contextBridge, ipcRenderer } from 'electron'

/**
 * Subscribe to a main -> renderer event and return an unsubscribe function.
 * The IPC event object is never passed to the renderer.
 * @param {string} channel
 * @param {(...args: unknown[]) => void} callback
 * @returns {() => void}
 */
function subscribe(channel, callback) {
  const listener = (_event, ...args) => callback(...args)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

// Custom APIs for renderer
const api = {
  // User Manager handler:
  isAuth: () => ipcRenderer.invoke('is-auth'),
  getUserName: () => ipcRenderer.invoke('get-user-name'),
  setLang: (lang) => ipcRenderer.invoke('set-lang', lang),
  getSystemLang: () => ipcRenderer.invoke('get-system-lang'),

  // Game Manager handlers:
  launchMC: () => ipcRenderer.invoke('launch-mc'),
  installGame: () => ipcRenderer.invoke('install-game'),
  getInstallState: () => ipcRenderer.invoke('get-install-state'),
  getIsGameRunning: () => ipcRenderer.invoke('is-game-running'),
  onGameRunningState: (callback) => subscribe('gameRunningState', callback),
  onGlobalProgress: (callback) => subscribe('globalProgress', callback),
  onCrashDetected: (callback) => subscribe('crashDetected', callback),
  sendCrashReport: (comment) => ipcRenderer.invoke('send-crash-report', comment),
  dismissCrashReport: () => ipcRenderer.invoke('dismiss-crash-report'),
  loginMS: () => ipcRenderer.invoke('login-ms'),
  loginMSNoReAsk: () => ipcRenderer.invoke('login-ms-no-re-ask'),
  logoutMS: () => ipcRenderer.invoke('logout-ms'),
  repairInstallation: () => ipcRenderer.invoke('repair-installation'),

  //Other handlers:
  getTotalRAM: () => ipcRenderer.invoke('get-total-ram'),
  getMaxAllocatableRAM: () => ipcRenderer.invoke('get-max-allocatable-ram'),
  openLocalGameFile: () => ipcRenderer.invoke('open-local-game-file'),
  openLogsFolder: () => ipcRenderer.invoke('open-logs-folder'),
  openCrashReportsFolder: () => ipcRenderer.invoke('open-crash-reports-folder'),
  getEnvironment: () => ipcRenderer.invoke('get-environment'),
  getServerSplash: () => ipcRenderer.invoke('get-server-splash'),
  setEnvironment: (id) => ipcRenderer.invoke('set-environment', id),

  // Nexus Savers
  saverSave: (key, value) => ipcRenderer.invoke('saver-save', key, value),
  saverLoad: (key) => ipcRenderer.invoke('saver-load', key),

  openDiscord: () => ipcRenderer.invoke('open-discord'),
  openWebsite: (url) => ipcRenderer.invoke('open-website', url),
  minimizeWindow: () => ipcRenderer.invoke('window-minimize'),
  closeWindow: () => ipcRenderer.invoke('window-close'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window-toggle-maximize'),
  isWindowMaximized: () => ipcRenderer.invoke('window-is-maximized'),
  onWindowMaximized: (callback) => subscribe('windowMaximized', callback),

  getInterfaceSize: () => ipcRenderer.invoke('get-interface-size'),
  setInterfaceSize: (percent) => ipcRenderer.invoke('set-interface-size', percent),
  onInterfaceSize: (callback) => subscribe('interfaceSize', callback),

  addNotification: (callback) => subscribe('add-notification', callback),

  // Shader Management ContextBridge APIs
  getInstalledShaders: () => ipcRenderer.invoke('get-installed-shaders'),
  getActiveShader: () => ipcRenderer.invoke('get-active-shader'),
  setActiveShader: (shaderName) => ipcRenderer.invoke('set-active-shader', shaderName),
  downloadShader: (downloadUrl, fileName) =>
    ipcRenderer.invoke('download-shader', { downloadUrl, fileName }),
  deleteShader: (fileName) => ipcRenderer.invoke('delete-shader', fileName),
  onShaderDownloadProgress: (callback) => subscribe('shader-download-progress', callback),
  openShaderpacksFolder: () => ipcRenderer.invoke('open-shaderpacks-folder'),

  // Metadata cache handlers
  getShaderMetadata: () => ipcRenderer.invoke('get-shader-metadata'),
  saveShaderMetadata: (fileName, metadata) =>
    ipcRenderer.invoke('save-shader-metadata', { fileName, metadata }),

  // Logger
  logger: (logLevel, message) => ipcRenderer.invoke('logger', logLevel, message)
}

// Only the curated `api` object is exposed. The window always runs with
// contextIsolation and sandbox enabled (see src/main/index.js).
try {
  contextBridge.exposeInMainWorld('api', api)
} catch (error) {
  console.error(`Failed in preload script: ${error}`)
}
