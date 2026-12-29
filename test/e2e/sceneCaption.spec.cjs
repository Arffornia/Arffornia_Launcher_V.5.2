// The plaque that describes the home background: always whole, in step with the scene, of one size.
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

const SCENE_COUNT = 5

async function resizeTo(size) {
  await run.app.evaluate(
    ({ BrowserWindow }, bounds) => BrowserWindow.getAllWindows()[0].setBounds(bounds),
    { x: 0, y: 0, ...size }
  )
  await expect
    .poll(() => run.window.evaluate((asked) => Math.abs(outerWidth - asked), size.width))
    .toBeLessThanOrEqual(1)
}

test('is there from the opening, whole, with the first scene', async () => {
  const { window } = run

  await expect(window.locator('.cap__scene.is-on')).toBeVisible({ timeout: 2000 })

  await expect(window.locator('.cap__scene.is-on .cap__title')).toHaveText('Gear line')
  await expect(window.locator('.cap__scene.is-on .cap__text')).toBeVisible()
})

test('keeps its size at every frame of every scene change, until the next one', async () => {
  const { window } = run
  await window.waitForTimeout(1500)

  const sizes = await window.evaluate(async (changes) => {
    const seen = new Set()
    const caption = document.querySelector('.cap')
    const watch = async (ms) => {
      const start = performance.now()
      while (performance.now() - start < ms) {
        await new Promise(requestAnimationFrame)
        const box = caption.getBoundingClientRect()
        const title = getComputedStyle(caption.querySelector('.is-on .cap__title')).fontSize
        const opacity = getComputedStyle(caption).opacity
        seen.add(`${box.left} ${box.top} ${box.width}x${box.height} ${title} ${opacity}`)
      }
    }
    for (let i = 0; i < changes; i++) {
      document.querySelector('.lf-top [data-bg="next"]').click()
      await watch(1600)
    }
    await watch(8500)
    return [...seen]
  }, SCENE_COUNT)

  expect(sizes).toHaveLength(1)
})

test('shows the new text before the new scene has finished fading in', async () => {
  const { window } = run
  await window.locator('.lf-top [data-bg="auto"]').click()

  const { textAt, sceneAt } = await window.evaluate(async () => {
    const start = performance.now()
    let textAt = null
    let sceneAt = null
    document.querySelector('.lf-top [data-bg="next"]').click()
    while ((textAt === null || sceneAt === null) && performance.now() - start < 5000) {
      await new Promise(requestAnimationFrame)
      const now = performance.now() - start
      const text = document.querySelector('.cap__scene.is-on')
      const scene = document.querySelector('.lf-scene-layer.is-on[data-layer="beehive"]')
      const isNew = text.textContent.includes('Beehive kiln')
      if (isNew && getComputedStyle(text).opacity === '1') textAt ??= now
      if (scene && getComputedStyle(scene).opacity === '1') sceneAt ??= now
    }
    return { textAt, sceneAt }
  })

  expect(textAt).not.toBeNull()
  expect(textAt).toBeLessThanOrEqual(sceneAt)
})

for (const [name, size, zoomSteps] of [
  ['1280x720', { width: 1280, height: 720 }, 0],
  ['1920x1080', { width: 1920, height: 1080 }, 0],
  ['1280x720 with the largest interface', { width: 1280, height: 720 }, 3]
]) {
  test(`lines up with the title and covers nothing at ${name}`, async () => {
    const { window } = run
    await resizeTo(size)
    await window.locator('nav a[href="#/settings"]').click()
    for (let i = 0; i < zoomSteps; i++) await window.locator('[data-size="larger"]').click()
    await window.locator('nav a[href="#/"]').click()
    await expect(window.locator('.lh-title')).toBeVisible()
    await window.waitForTimeout(700)

    const gaps = await window.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect()
      const cap = box('.cap')
      const bar = box('.lf-top .lf-scene')
      return {
        margin: Math.abs(cap.left - box('.lh-copy').left),
        overTitle: box('.lh-copy').top - cap.bottom,
        besideBar: Math.max(bar.left - cap.right, cap.top - bar.bottom)
      }
    })

    // No room for the description over the title in a page this low.
    await expect(window.locator('.cap__scene.is-on .cap__text')).toBeVisible({
      visible: zoomSteps === 0
    })
    await shot(window, `caption-${name.replaceAll(' ', '-')}`)
    expect(gaps.margin).toBeLessThan(1)
    expect(gaps.overTitle).toBeGreaterThan(20)
    expect(gaps.besideBar).toBeGreaterThan(0)
  })
}

test('comes back with its text, not as an empty box', async () => {
  const { window } = run
  await window.locator('.lf-top [data-bg="auto"]').click()
  await window.locator('.lf-scroll').evaluate((el) => el.scrollTo(0, 600))
  await expect(window.locator('.cap')).toBeHidden()
  await window.waitForTimeout(600)

  const emptyFrames = await window.evaluate(async () => {
    const visibility = (selector) => getComputedStyle(document.querySelector(selector)).visibility
    document.querySelector('.lf-scroll').scrollTo(0, 0)
    let empty = 0
    let shown = 0
    const start = performance.now()
    while (performance.now() - start < 1000) {
      await new Promise(requestAnimationFrame)
      if (visibility('.cap') !== 'visible') continue
      shown++
      if (visibility('.cap__scene.is-on') !== 'visible') empty++
    }
    return shown ? empty : -1
  })

  expect(emptyFrames).toBe(0)
})

test('takes no mouse, stays in fullscreen and leaves the other pages', async () => {
  const { window, errors } = run
  const caption = window.locator('.cap')
  await expect(caption).toHaveCSS('pointer-events', 'none')

  await window.locator('.lf-top [data-bg="full"]').click()
  await expect(caption).toBeVisible()
  await window.keyboard.press('Escape')

  await window.locator('nav a[href="#/settings"]').click()
  await expect(caption).toBeHidden()
  await expect(window.locator('.cap__scene.is-on')).toBeHidden()
  expect(errors).toEqual([])
})

test('leaves the Minecraft notice to the foot of the page and to the settings', async () => {
  const { window } = run
  const notice = window.getByText(/Not an official Minecraft product/)

  await expect(notice).toHaveCount(1)
  await expect(notice).not.toBeInViewport()

  await window.locator('nav a[href="#/settings"]').click()
  await expect(window.locator('#minecraftDisclaimer')).toHaveText(/Not an official Minecraft/)
})
