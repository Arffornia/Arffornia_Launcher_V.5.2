const fs = require('fs')
const path = require('path')
const { _electron: electron } = require('@playwright/test')
const { mockRemoteEndpoints } = require('./fixtures.cjs')

const APP_DIR = path.resolve(__dirname, '../..')
const MAIN_PROCESS_MOCKS = path.join(__dirname, 'mainProcessMocks.cjs')

/**
 * Start the launcher with its data root in a throwaway directory (XDG_DATA_HOME on Linux,
 * LOCALAPPDATA on Windows), so a run never touches the real install.
 * --no-sandbox: CI runners and containers cannot use Chromium's SUID / user-namespace sandbox.
 * The renderer isolation checked in the tests (contextIsolation, no Node in the page) does not
 * depend on it.
 * --password-store=basic: the session is encrypted with Chromium's fixed key, never through the
 * keyring of whoever runs the tests.
 * @param {string} workDir
 * @param {{ mockMainProcess?: boolean, networkDown?: boolean }} [options]
 *   mockMainProcess fakes Microsoft login in the main process; networkDown also makes every
 *   non-loopback DNS lookup of the main process fail (needs mockMainProcess).
 */
async function launchApp(workDir, { mockMainProcess = false, networkDown = false } = {}) {
  const app = await electron.launch({
    args: [
      ...(mockMainProcess ? ['--require', MAIN_PROCESS_MOCKS] : []),
      '--no-sandbox',
      '--password-store=basic',
      `--user-data-dir=${path.join(workDir, 'electron')}`,
      APP_DIR
    ],
    cwd: workDir,
    env: {
      ...process.env,
      XDG_DATA_HOME: workDir,
      LOCALAPPDATA: workDir,
      NODE_ENV: 'production',
      ELECTRON_ENABLE_LOGGING: '1',
      ...(networkDown ? { E2E_NETWORK_DOWN: '1' } : {})
    }
  })
  const window = await app.firstWindow()
  // Requests from the Electron renderer are only intercepted at page level. Install the mocks,
  // then reload so the first data fetches go through them.
  const unexpected = await mockRemoteEndpoints(window)
  await window.reload()
  const errors = []
  window.on('pageerror', (err) => errors.push(String(err)))
  window.on('console', (msg) => {
    // WebGL is unavailable on headless CI machines (3D skin viewer); not an app error.
    if (msg.type() === 'error' && !/WebGL/i.test(msg.text())) errors.push(msg.text())
  })
  await window.waitForLoadState('domcontentloaded')
  return { app, window, errors, unexpected }
}

/** Saves a screenshot under E2E_SCREENSHOT_DIR when set (proof for reviews); no-op otherwise. */
async function shot(window, name) {
  const dir = process.env.E2E_SCREENSHOT_DIR
  if (!dir) return
  fs.mkdirSync(dir, { recursive: true })
  // Route changes fade in; a shot taken mid-fade cannot be compared pixel for pixel across runs.
  await window.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {}))
    )
  )
  await window.screenshot({ path: path.join(dir, `${name}.png`) })
}

module.exports = { APP_DIR, launchApp, shot }
