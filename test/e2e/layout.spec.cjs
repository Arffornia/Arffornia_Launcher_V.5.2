// Every page fits its window: nothing leaves on the right, in both languages, at the sizes players use.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test, expect } = require('@playwright/test')
const { launchApp, shot } = require('./launch.cjs')

const SIZES = [
  [640, 480],
  [1100, 700],
  [1280, 800]
]
const PAGES = [
  '',
  'stages',
  'settings',
  'profile/PlayerOne',
  'notification',
  'shaders',
  'highlight'
]

let workDir
test.beforeEach(() => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-e2e-'))
})
test.afterEach(() => {
  fs.rmSync(workDir, { recursive: true, force: true })
})

/** What sticks out of the window, and texts or controls cut by a box that does not scroll. */
const cutElements = () => {
  const describe = (el) =>
    `${el.tagName.toLowerCase()}.${el.classList.value.replaceAll(' ', '.')} "${el.textContent.trim().slice(0, 30)}"`
  const clipper = (el) => {
    for (let box = el.parentElement; box; box = box.parentElement) {
      if (getComputedStyle(box).overflowX !== 'visible') return box
    }
    return document.documentElement
  }
  const found = []
  for (const el of document.querySelectorAll('.lf-rail *, .lf-scroll *, .lf-top *')) {
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
    if (!hasText && !el.matches('button, a, input, select, .ui-panel')) continue
    if (el.closest('[aria-hidden="true"]')) continue
    const box = el.getBoundingClientRect()
    if (box.width < 2 || box.height < 2) continue
    const clip = clipper(el)
    const style = getComputedStyle(clip)
    const scrollsSideways = /auto|scroll/.test(style.overflowX) && !clip.matches('.lf-scroll')
    const limit = Math.min(clip.getBoundingClientRect().right, innerWidth)
    if (!scrollsSideways && style.textOverflow !== 'ellipsis' && box.right > limit + 1) {
      found.push(`${describe(el)} +${Math.round(box.right - limit)}px`)
    }
  }
  return found
}

for (const lang of ['fr', 'en']) {
  test(`every page fits its window in ${lang}`, async () => {
    test.setTimeout(150_000)
    const { app, window } = await launchApp(workDir, { mockMainProcess: true })
    try {
      await window.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
      await window.evaluate(() => (location.hash = '#/settings'))
      await window.locator(`[data-lang="${lang}"]`).click()
      const cut = {}
      for (const [width, height] of SIZES) {
        await app.evaluate(
          ({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setBounds(size),
          { x: 0, y: 0, width, height }
        )
        // The page is zoomed to its window, and the width it reads back is rounded.
        await expect
          .poll(() => window.evaluate((asked) => Math.abs(outerWidth - asked), width))
          .toBeLessThanOrEqual(1)
        for (const page of PAGES) {
          await window.evaluate((hash) => (location.hash = hash), `#/${page}`)
          await window.waitForTimeout(900)
          const name = `${lang}-${width}-${page.split('/')[0] || 'home'}`
          const elements = await window.evaluate(cutElements)
          if (elements.length > 0) cut[name] = elements
          await shot(window, name)
        }
      }
      expect(cut).toEqual({})
    } finally {
      await app.close()
    }
  })
}
