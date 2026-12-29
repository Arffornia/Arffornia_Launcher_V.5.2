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

/** Answers the server-list ping of the main process with `splashes` instead of the real server. */
async function stubServerSplash(app, window, splashes) {
  await app.evaluate(({ ipcMain }, value) => {
    ipcMain.removeHandler('get-server-splash')
    ipcMain.handle('get-server-splash', () => value)
  }, splashes)
  await window.reload()
}

test('shows the server MOTD line as a splash next to the title', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    await stubServerSplash(app, window, { en: 'Your factory.', fr: 'Ton usine.' })

    await expect(window.locator('.lh-splash')).toHaveText(/^(Your factory\.|Ton usine\.)$/)
    await shot(window, 'home-splash')
  } finally {
    await app.close()
  }
})

test('stands a long splash over the right half of the last letter, clear of the words around it', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    const line = 'Un bonbon ou un sort ? Le Wither a choisi pour vous.'
    await stubServerSplash(app, window, { en: line, fr: line })
    await expect(window.locator('.lh-splash')).toBeVisible()

    await window.evaluate(() =>
      Promise.all(
        document
          .querySelector('.lh-splash')
          .getAnimations()
          .map((animation) => animation.finished)
      )
    )
    const gap = await window.evaluate(() => {
      const letters = document.querySelector('.lh-title').firstChild
      const range = document.createRange()
      range.setStart(letters, letters.length - 1)
      range.setEnd(letters, letters.length)
      const last = range.getBoundingClientRect()
      const eyebrow = document.createRange()
      eyebrow.selectNodeContents(document.querySelector('.lh-copy .ui-eyebrow'))
      const words = eyebrow.getBoundingClientRect()
      const splash = document.querySelector('.lh-splash')
      const box = splash.getBoundingClientRect()
      const angle = parseFloat(getComputedStyle(splash.firstElementChild).rotate)
      const slope = Math.tan((angle * Math.PI) / 180)
      const middle = (box.left + box.right) / 2
      return {
        aside: middle - (last.left + last.width * 0.75),
        // The lower edge of the tilted text, where the small line over the title ends.
        overEyebrow: words.top - (box.bottom - (middle - words.right) * slope),
        overTitle: last.top + last.height * 0.15 - box.bottom
      }
    })
    await shot(window, 'home-splash-long')
    expect(await window.locator('.lh-splash').textContent()).toContain('sort\u00a0?')
    expect(Math.abs(gap.aside)).toBeLessThan(6)
    expect(gap.overEyebrow).toBeGreaterThan(-3)
    expect(gap.overTitle).toBeGreaterThan(0)
  } finally {
    await app.close()
  }
})

test('hides the splash when the server is closed, where the wider button takes its place', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    await stubServerSplash(app, window, { en: 'Your factory.', fr: 'Ton usine.' })
    await expect(window.locator('.lh-splash')).toBeVisible()

    await window.route(/api\.mcstatus\.io\//, (route) => route.fulfill({ json: { online: false } }))
    await window.reload()

    await expect(window.locator('[data-server="closed"]')).toBeVisible()
    await expect(window.locator('.lh-splash')).toHaveCount(0)
  } finally {
    await app.close()
  }
})

test('offers the install under a closed server, with its note clear of the title and the news', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    await window.route(/api\.mcstatus\.io\//, (route) => route.fulfill({ json: { online: false } }))
    await window.reload()
    await expect(window.locator('.lb-play')).toHaveText(/^(Install|Installer)$/)
    await expect(window.locator('.lb-play')).toBeEnabled()

    for (const [width, height] of [
      [640, 480],
      [1280, 800],
      [1920, 1080]
    ]) {
      await window.setViewportSize({ width, height })
      const gap = await window.evaluate(() => {
        const box = (selector) => document.querySelector(selector).getBoundingClientRect()
        return {
          above: box('.lh-note').top - box('.lb-play').bottom,
          below: box('.lh-body .ui-eyebrow').top - box('.lh-note').bottom,
          right: innerWidth - box('.lh-note').right
        }
      })
      expect(gap.above).toBeGreaterThan(6)
      expect(gap.below).toBeGreaterThan(12)
      expect(gap.right).toBeGreaterThan(0)
    }
    await shot(window, 'home-closed')
  } finally {
    await app.close()
  }
})

test('hides the splash when the server cannot be pinged', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    await stubServerSplash(app, window, null)

    await expect(window.locator('.lb-play')).toBeVisible()
    await expect(window.locator('.lh-splash')).toHaveCount(0)
  } finally {
    await app.close()
  }
})
