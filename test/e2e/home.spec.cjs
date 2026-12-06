// Home page behaviour that needs a real renderer: scroll reveals and the launcher's own tooltips.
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

/** Wheel steps of 100 px, like a mouse, so each section crosses the view edge gradually. */
async function wheel(window, steps) {
  await window.mouse.move(600, 400)
  for (let i = 0; i < Math.abs(steps); i++) {
    await window.mouse.wheel(0, Math.sign(steps) * 100)
    await window.waitForTimeout(60)
  }
  await window.waitForTimeout(400)
}

test('reveals replay when a section comes back into view while scrolling down', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    const shop = window.locator('.lh-shop')
    await expect(window.locator('.lb-play')).toBeVisible()
    await expect(shop).not.toHaveClass(/\bin\b/)

    await wheel(window, 12)
    await expect(shop).toHaveClass(/\bin\b/)

    await wheel(window, -3)
    await expect(shop).toHaveClass(/\bin\b/)

    await wheel(window, -12)
    await expect(shop).not.toHaveClass(/\bin\b/)

    await wheel(window, 12)
    await expect(shop).toHaveClass(/\bin\b/)
  } finally {
    await app.close()
  }
})

test('top bar buttons show the launcher tooltip on hover and on keyboard focus', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    const tip = window.locator('.lf-tip')
    await window.getByRole('button', { name: 'Discord' }).hover()
    await expect(tip).toHaveClass(/is-on/)
    await expect(tip).toHaveText('Discord')
    await expect(window.getByRole('button', { name: 'Discord' })).toHaveAttribute(
      'aria-describedby',
      'lf-tip'
    )
    await shot(window, 'tooltip')

    await window.mouse.move(600, 500)
    await expect(tip).toBeHidden()

    await window.getByRole('button', { name: 'Arffornia website' }).focus()
    await window.keyboard.press('Tab')
    await expect(tip).toHaveText('Discord')
    expect(await window.locator('[title]').count()).toBe(0)
  } finally {
    await app.close()
  }
})
