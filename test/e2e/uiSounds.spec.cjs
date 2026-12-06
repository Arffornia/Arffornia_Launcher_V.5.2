// Interface sounds: decoded from the packaged files and played through Web Audio.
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

const countSoundStarts = (window) =>
  window.evaluate(() => {
    window.soundStarts = 0
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.soundStarts++
      return start.apply(this, args)
    }
  })
const soundStarts = (window) => window.evaluate(() => window.soundStarts)

test('buttons click, and the Settings switch silences the launcher', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    await countSoundStarts(window)
    await window.locator('nav a[href="#/settings"]').click()
    const toggle = window.locator('#ui-sounds')
    await expect(toggle).toBeChecked()
    const page = await soundStarts(window)
    expect(page).toBeGreaterThan(0)

    await window.locator('.ls-jump .ui-chip').first().click()
    await expect.poll(() => soundStarts(window)).toBeGreaterThan(page)

    await window.waitForTimeout(300)
    const beforeHover = await soundStarts(window)
    await window.locator('nav a[href="#/shaders"]').hover()
    await expect.poll(() => soundStarts(window)).toBeGreaterThan(beforeHover)

    for (const theme of ['dark', 'light']) {
      await window.evaluate((value) => (document.documentElement.dataset.theme = value), theme)
      await window.locator('#ui-sounds').scrollIntoViewIfNeeded()
      await window.waitForTimeout(500)
      await shot(window, `settings-sounds-${theme}`)
    }

    await toggle.click()
    await expect(toggle).not.toBeChecked()
    await expect(window.locator('#ui-sound-volume')).toBeDisabled()
    await window.waitForTimeout(100)
    const silenced = await soundStarts(window)
    await window.locator('.ls-jump .ui-chip').nth(1).click()
    await window.locator('nav a[href="#/"]').click()
    await window.waitForTimeout(500)
    expect(await soundStarts(window)).toBe(silenced)
  } finally {
    await app.close()
  }
})
