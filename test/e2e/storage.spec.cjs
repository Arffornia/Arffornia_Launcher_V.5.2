// Settings > Storage and troubleshooting. Folders are opened through the main process, which
// mainProcessMocks.cjs records instead of opening a file manager.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test, expect } = require('@playwright/test')
const { launchApp, shot } = require('./launch.cjs')

let workDir
test.beforeEach(() => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-e2e-'))
})
test.afterEach(() => {
  fs.rmSync(workDir, { recursive: true, force: true })
})

test('opens the logs and crash folders of the game and asks before repairing', async () => {
  const { app, window, errors } = await launchApp(workDir, { mockMainProcess: true })
  try {
    await window.locator('nav a[href="#/settings"]').click()
    await window.locator('#set-storage').scrollIntoViewIfNeeded()

    await window.locator('#open-logs-dir').click()
    await window.locator('#open-crash-dir').click()
    const opened = () =>
      app.evaluate(() => globalThis.e2eOpenedPaths.map((p) => p.split(/[\\/]/).slice(-2).join('/')))
    await expect.poll(opened).toEqual(['game/logs', 'game/crash-reports'])
    expect(await app.evaluate(() => globalThis.e2eOpenedPaths)).toEqual([
      expect.stringContaining(workDir),
      expect.stringContaining(workDir)
    ])
    await shot(window, 'settings-storage')

    await window.locator('#repair-install').click()
    await expect(window.locator('#repair-confirm')).toBeVisible()
    await shot(window, 'settings-repair-confirm')
    await window.getByRole('button', { name: 'Cancel' }).click()
    await expect(window.locator('#repair-install')).toBeEnabled()
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
