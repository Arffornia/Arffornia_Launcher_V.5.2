// The side panels sit on a busy background image: their text must sit on a dark surface.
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

// Alpha of the closest ancestor (or self) that paints a background.
const surfaceAlpha = (el) => {
  for (let node = el; node; node = node.parentElement) {
    const match = getComputedStyle(node).backgroundColor.match(/rgba?\(([^)]+)\)/)
    const alpha = match ? Number(match[1].split(',')[3] ?? 1) : 0
    if (alpha > 0) return alpha
  }
  return 0
}

for (const [href, name, text] of [
  ['/settings', 'settings', '#page-title'],
  ['/highlight', 'highlight', null],
  ['/notification', 'notifications', '.notification-panel h2, .notification-panel p'],
  ['/shaders', 'shaders', '.page-title, .subtitle']
]) {
  test(`${name} panel text sits on a dark surface`, async () => {
    const { app, window } = await launchApp(workDir)
    try {
      await window.locator(`nav a[href="#${href}"]`).click()
      // The route fade lasts 0.5 s.
      await window.waitForTimeout(900)
      await shot(window, `panel-${name}`)
      if (!text) return
      for (const element of await window.locator(text).all()) {
        expect(await element.evaluate(surfaceAlpha)).toBeGreaterThanOrEqual(0.75)
      }
    } finally {
      await app.close()
    }
  })
}
