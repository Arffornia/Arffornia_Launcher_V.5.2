// The frameless window draws minimize, maximize/restore and close in the top bar.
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

const mainWindowMaximized = (app) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMaximized())

test('the maximize button toggles the window and follows maximizes done outside it', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    const button = window.locator('.lf-win--max')
    const buttons = window.locator('.lf-grp--win .lf-win')
    await expect(buttons).toHaveCount(3)
    await expect(buttons.nth(1)).toHaveClass(/lf-win--max/)
    await expect(button).toHaveAttribute('data-maximized', 'false')
    await expect(button).toHaveAttribute('aria-label', 'Maximize')

    await button.click()
    await expect(button).toHaveAttribute('data-maximized', 'true')
    await expect(button).toHaveAttribute('aria-label', 'Restore down')
    expect(await mainWindowMaximized(app)).toBe(true)
    for (const theme of ['dark', 'light']) {
      await window.evaluate((value) => (document.documentElement.dataset.theme = value), theme)
      await button.hover()
      await window.waitForTimeout(400)
      await shot(window, `window-maximized-${theme}`)
    }

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].unmaximize())
    await expect(button).toHaveAttribute('data-maximized', 'false')
    for (const theme of ['dark', 'light']) {
      await window.evaluate((value) => (document.documentElement.dataset.theme = value), theme)
      await button.hover()
      await window.waitForTimeout(400)
      await shot(window, `window-restored-${theme}`)
    }
  } finally {
    await app.close()
  }
})
