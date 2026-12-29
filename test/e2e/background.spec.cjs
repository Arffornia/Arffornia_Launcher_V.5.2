// The background scenes: the change the owner approved (fade and slight zoom out), and still photos.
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

test('a new scene fades in over 0.7 s while it zooms out, and its video waits for the end', async () => {
  const { window, errors } = run
  await window.locator('.lf-top [data-bg="auto"]').click()

  const frames = await window.evaluate(async () => {
    const seen = []
    const start = performance.now()
    document.querySelector('.lf-top [data-bg="next"]').click()
    while (performance.now() - start < 2500) {
      await new Promise(requestAnimationFrame)
      const layer = document.querySelector('.lf-scene-layer[data-layer="beehive"]')
      if (!layer) continue
      const style = getComputedStyle(layer)
      seen.push({
        scale: new DOMMatrix(style.transform).a,
        opacity: Number(style.opacity),
        videoShown: Number(getComputedStyle(layer.querySelector('video')).opacity) > 0,
        durations: style.transitionDuration
      })
    }
    return seen
  })

  expect(frames[0].durations).toBe('0.7s, 1.2s')
  expect(frames[0].scale).toBeGreaterThan(1.03)
  expect(frames.at(-1)).toMatchObject({ scale: 1, opacity: 1, videoShown: true })
  expect(frames.filter((frame) => frame.videoShown && frame.scale > 1.001)).toEqual([])
  expect(errors).toEqual([])
})

test('a scene picked twice in a row still fades in', async () => {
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

  await expect
    .poll(() => photo.evaluate((el) => el.getAnimations({ subtree: true }).length))
    .toBe(0)
  await expect(photo).toHaveCSS('transform', 'none')
})

test('with reduced motion, a scene change never shows the bare page', async () => {
  const { window } = run
  await window.emulateMedia({ reducedMotion: 'reduce' })
  await window.reload()
  await window.waitForTimeout(1000)

  const covered = await window.evaluate(async () => {
    const seen = []
    const start = performance.now()
    document.querySelector('.lf-top [data-bg="next"]').click()
    while (performance.now() - start < 1500) {
      await new Promise(requestAnimationFrame)
      const layers = [...document.querySelectorAll('.lf-scene-layer')]
      seen.push(
        layers.some(
          (el) => getComputedStyle(el).opacity === '1' && el.querySelector('img').complete
        )
      )
    }
    return seen
  })

  expect(covered).not.toContain(false)
  await expect(window.locator('.lf-scene-layer')).toHaveCount(1)
  await expect(window.locator('.lf-scene-layer')).toHaveAttribute('data-layer', 'beehive')
})
