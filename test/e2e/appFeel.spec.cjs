// The launcher feels like an application: no text selection, a size that follows the window, and
// dropdowns that look like the rest.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test, expect } = require('@playwright/test')
const { launchApp, shot } = require('./launch.cjs')

let workDir
let run
test.beforeEach(async () => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-e2e-'))
  run = await launchApp(workDir)
})
test.afterEach(async () => {
  await run.app.close()
  fs.rmSync(workDir, { recursive: true, force: true })
})

const zoom = (app) =>
  app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomFactor())
/** Playwright's own key events skip before-input-event: this goes through Electron. */
const pressInWindow = (app, keyCode) =>
  app.evaluate(({ BrowserWindow }, key) => {
    const { webContents } = BrowserWindow.getAllWindows()[0]
    webContents.sendInputEvent({ type: 'keyDown', keyCode: key, modifiers: ['control'] })
    webContents.sendInputEvent({ type: 'keyUp', keyCode: key, modifiers: ['control'] })
  }, keyCode)
const selection = (window) => window.evaluate(() => String(getSelection()))

test('labels cannot be selected, the version can', async () => {
  const { window } = run
  await window.locator('.lh-title').dblclick()
  await window.keyboard.press('Control+a')
  expect(await selection(window)).toBe('')

  await window.locator('nav a[href="#/settings"]').click()
  await window.locator('#launcherVersion').dblclick()

  expect(await selection(window)).not.toBe('')
})

test('the interface grows with the window, obeys Ctrl + / - / 0 and is remembered', async () => {
  const { app, window } = run
  expect(await zoom(app)).toBeCloseTo(1, 2)

  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1920, height: 1080 })
  )
  await expect.poll(() => zoom(app)).toBeCloseTo(1.35, 2)
  await window.locator('nav a[href="#/settings"]').click()
  expect(await zoom(app)).toBeCloseTo(1.35, 2)

  await pressInWindow(app, '-')
  await expect(window.locator('.lp-size output')).toHaveText('90 %')
  await expect.poll(() => zoom(app)).toBeCloseTo(1.2, 2)
  await pressInWindow(app, '0')
  await expect(window.locator('.lp-size output')).toHaveText('100 %')
  await window.locator('[data-size="larger"]').click()
  await expect(window.locator('.lp-size output')).toHaveText('110 %')

  await window.reload()
  await expect.poll(() => zoom(app)).toBeCloseTo(1.5, 2)
  const saved = fs
    .readdirSync(workDir, { recursive: true })
    .find((name) => name.endsWith('launcherOptions.json'))
  expect(JSON.parse(fs.readFileSync(path.join(workDir, saved), 'utf8')).interfaceSize).toBe(110)
})

test('a dropdown opens its own styled list and keeps no outline after a mouse choice', async () => {
  const { window, errors } = run
  await window.locator('nav a[href="#/settings"]').click()
  const ram = window.locator('#ram-select')
  await window.waitForTimeout(700)

  await ram.click()
  const option = ram.locator('option').nth(1)
  await expect(option).toBeVisible()
  await window.waitForTimeout(250)
  await shot(window, 'select-open')
  await option.click()
  await window.mouse.move(5, 300)
  await expect(ram).toHaveValue('2')
  await window.waitForTimeout(300)

  const look = await ram.evaluate((el) => {
    const { outlineStyle, boxShadow } = getComputedStyle(el)
    return { outlineStyle, ring: boxShadow }
  })
  expect(look.outlineStyle).toBe('none')
  expect(look.ring).toContain('0px 0px 0px 1px inset')
  expect(errors).toEqual([])
})
