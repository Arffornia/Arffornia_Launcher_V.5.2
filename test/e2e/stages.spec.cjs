// The Paliers page reads the player's progression from the website API (mocked in fixtures.cjs).
// Microsoft login is faked in the main process (mainProcessMocks.cjs).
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

test('asks to sign in, then shows the current stage, its milestones and the next unlocks', async () => {
  const { app, window, errors, unexpected } = await launchApp(workDir, { mockMainProcess: true })
  try {
    await window.locator('nav a[href="#/stages"]').click()
    const signIn = window.getByRole('button', { name: 'Sign in' })
    await expect(signIn).toBeVisible()
    await shot(window, 'stages-signed-out')

    await signIn.click()

    await expect(window.locator('.lst-now__title')).toHaveText('Stage 2')
    await expect(window.locator('.lst-track li.is-done')).toHaveCount(1)
    await expect(window.locator('.lst-track li.is-current')).toHaveCount(1)
    await expect(window.locator('.lst-next li')).toHaveText([/The energy bank/])
    await expect(window.locator('.lst-ms.is-available')).toHaveText(/The energy bank/)
    await expect(window.locator('.lst-ms.is-locked')).toHaveText(/Reinforced crate/)
    await shot(window, 'stages')

    await window.locator('.lst-track li.is-done .lst-node').click()
    await expect(window.locator('.lst-ms.is-done')).toHaveText(/First power/)
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  } finally {
    await app.close()
  }
})
