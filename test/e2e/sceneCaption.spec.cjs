// The museum plaque of the home background: open after each scene change, then a chip.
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

test('the background caption opens on each scene, collapses, and reopens on demand', async () => {
  const { app, window, errors } = await launchApp(workDir)
  try {
    const caption = window.locator('.cap')
    const pin = caption.getByRole('button', { name: 'Show the description' })
    const unpin = caption.getByRole('button', { name: 'Hide the description' })
    await window.locator('.lf-top [data-bg="auto"]').click()

    await window.locator('.lf-top [data-bg="next"]').click()
    await expect(caption.locator('.cap__title')).toHaveText('Beehive kiln')
    await expect(caption).toHaveClass(/is-open/)
    await expect(caption.locator('.cap__by')).toHaveText('Render by the Arffornia team')

    await expect(caption).not.toHaveClass(/is-open/, { timeout: 9000 })
    await expect(caption.locator('.cap__text')).toHaveCount(0)

    await window.locator('nav a[href="#/settings"]').focus()
    await window.keyboard.press('Tab')
    await expect(pin).toBeFocused()
    await expect(caption).toHaveClass(/is-open/)
    await window.keyboard.press('Enter')
    await window.locator('.lb-play').focus()
    await expect(unpin).toHaveAttribute('aria-pressed', 'true')
    await expect(caption).toHaveClass(/is-open/)
    await shot(window, 'caption-pinned')
    await unpin.click()
    await window.mouse.move(700, 600)
    await expect(caption).not.toHaveClass(/is-open/)

    await window.locator('.lf-top [data-bg="full"]').click()
    await expect(caption).toBeVisible()
    await window.keyboard.press('Escape')

    await window.locator('nav a[href="#/settings"]').click()
    await expect(caption).toBeHidden()
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
