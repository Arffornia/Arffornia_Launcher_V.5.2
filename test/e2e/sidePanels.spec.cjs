// The pages sit on a busy background image: their text must sit on a tinted glass panel.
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
  ['/settings', 'settings', '.lp-card .lp-row__txt'],
  ['/notification', 'notifications', '.ln-empty p'],
  ['/stages', 'stages', '.lst-sum--note p']
]) {
  test(`${name} text sits on a glass panel`, async () => {
    const { app, window } = await launchApp(workDir)
    try {
      await window.locator(`nav a[href="#${href}"]`).click()
      await window.waitForTimeout(700)
      await shot(window, `panel-${name}`)
      const elements = await window.locator(text).all()
      expect(elements.length).toBeGreaterThan(0)
      for (const element of elements) {
        expect(await element.evaluate(surfaceAlpha)).toBeGreaterThanOrEqual(0.55)
      }
    } finally {
      await app.close()
    }
  })
}
