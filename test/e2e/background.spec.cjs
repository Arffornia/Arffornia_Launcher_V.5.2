// The background scenes: a video is already moving when it fades in, and photos never move.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test, expect } = require('@playwright/test')
const { launchApp } = require('./launch.cjs')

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

/** Records the first frame at which each scene starts to be seen, and where its video is then. */
const recordFades = (window) =>
  window.evaluate(() => {
    globalThis.fades = {}
    const look = () => {
      for (const layer of document.querySelectorAll('.lf-scene-layer.is-on')) {
        const video = layer.querySelector('video')
        globalThis.fades[layer.dataset.layer] ??= {
          at: video && video.currentTime,
          paused: video && video.paused,
          transform: getComputedStyle(layer).transform
        }
      }
      requestAnimationFrame(look)
    }
    look()
  })

test('the next video moves before it is visible, and its layer does not zoom', async () => {
  const { window, errors } = run
  await window.waitForTimeout(2500)
  await recordFades(window)

  await window.locator('.lf-top [data-bg="next"]').click()
  await expect(window.locator('.lf-scene-layer[data-layer="beehive"]')).toHaveClass(/is-on/)
  const fades = await window.evaluate(() => globalThis.fades)

  expect(fades.beehive.at).toBeGreaterThan(0)
  expect(fades.beehive.paused).toBe(false)
  expect(fades.beehive.transform).toBe('none')
  expect(errors).toEqual([])
})

test('a scene that was not loaded ahead still fades in', async () => {
  const { window } = run
  await window.locator('.lf-top [data-bg="auto"]').click()
  await window.evaluate(() => {
    globalThis.started = []
    document.addEventListener('transitionrun', (event) => {
      const layer = event.target.dataset?.layer
      if (layer) globalThis.started.push(layer)
    })
  })

  for (let i = 0; i < 2; i++) await window.locator('.lf-top [data-bg="prev"]').click()

  await expect.poll(() => window.evaluate(() => globalThis.started)).toContain('mill')
})

test('a new theme changes the scene at once', async () => {
  const { window } = run
  await window.locator('nav a[href="#/settings"]').click()
  await window.locator('[data-theme-choice="light"]').click()

  await expect(window.locator('html')).toHaveAttribute('data-theme', 'light')

  await expect(window.locator('.lf-scene-layer.is-on')).toHaveCount(1, { timeout: 1000 })
  await expect(window.locator('.lf-scene-layer.is-on img')).toHaveAttribute('src', /day/)
})

test('a photo stays still and leaves one layer behind it', async () => {
  const { window } = run
  await window.locator('.lf-top [data-bg="auto"]').click()

  for (let i = 0; i < 2; i++) await window.locator('.lf-top [data-bg="prev"]').click()
  const photo = window.locator('.lf-scene-layer[data-layer="mill"]')
  await expect(photo).toHaveClass(/is-on/)
  await expect(window.locator('.lf-scene-layer.is-on')).toHaveCount(1)

  expect(await photo.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0)
})
