// The Paliers page shows the website's progression viewer in a <webview>. The guest is a plain web
// page: no preload, no Node, its own session, and it stays on the viewer pages of the environment's
// website. Every other link opens in the browser.

import { session } from 'electron'
import { SITE_VIEWER_PARTITION } from '../shared/endpoints'

const VIEWER_PATH = /^\/progression(\/[^/]+)?\/?$/

/**
 * @param {unknown} url
 * @param {string} origin the environment's website origin, e.g. https://arffornia.com
 * @returns {boolean} true for the viewer pages (`/progression`, `/progression/<player>`) of `origin`
 */
export function isSiteViewerUrl(url, origin) {
  try {
    const parsed = new URL(String(url))
    return (
      parsed.protocol === 'https:' &&
      parsed.origin === origin &&
      !parsed.username &&
      !parsed.password &&
      VIEWER_PATH.test(parsed.pathname)
    )
  } catch {
    return false
  }
}

/**
 * Forces the guest's web preferences, whatever the renderer asked for.
 * @returns {boolean} false when the webview must not be attached
 */
export function lockGuestPreferences(webPreferences, params, origin) {
  delete webPreferences.preload
  webPreferences.nodeIntegration = false
  webPreferences.nodeIntegrationInSubFrames = false
  webPreferences.contextIsolation = true
  webPreferences.sandbox = true
  webPreferences.webSecurity = true
  webPreferences.allowRunningInsecureContent = false
  webPreferences.partition = SITE_VIEWER_PARTITION
  return params?.partition === SITE_VIEWER_PARTITION && isSiteViewerUrl(params?.src, origin)
}

/**
 * @param {Electron.WebContents} host the main window's web contents
 * @param {{ origin: string, openExternal: (url: string) => unknown, logger: { warn: (m: string) => void } }} options
 */
export function guardSiteViewer(host, { origin, openExternal, logger }) {
  session.fromPartition(SITE_VIEWER_PARTITION).setPermissionRequestHandler((_wc, _p, done) => {
    done(false)
  })

  host.on('will-attach-webview', (event, webPreferences, params) => {
    if (!lockGuestPreferences(webPreferences, params, origin)) {
      event.preventDefault()
      logger.warn(`Blocked a webview on ${String(params?.src).slice(0, 200)}`)
    }
  })

  host.on('did-attach-webview', (_event, guest) => {
    guest.setWindowOpenHandler(({ url }) => {
      openExternal(url)
      return { action: 'deny' }
    })
    guest.on('will-navigate', (event, url) => {
      if (isSiteViewerUrl(url, origin)) return
      event.preventDefault()
      openExternal(url)
    })
    guest.on('will-redirect', (event, url) => {
      if (!isSiteViewerUrl(url, origin)) event.preventDefault()
    })
  })
}
