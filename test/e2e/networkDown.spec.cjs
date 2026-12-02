// Launch with the network down (the DNS failure that hurt on 2026-11-29): the player gets a clear,
// retryable message, never the raw getaddrinfo error. Microsoft login and DNS are faked in the
// main process (mainProcessMocks.cjs); nothing leaves the machine.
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

// The launch retries for about 10 s before giving up.
test.setTimeout(90_000)

for (const [lang, message] of [
  ['en', /The Java download server is unreachable\. Check your connection, then try again\./],
  ['fr', /Le serveur de téléchargement de Java est injoignable\./]
]) {
  test(`launch with no network shows a retryable ${lang} message instead of a DNS error`, async () => {
    const { app, window } = await launchApp(workDir, { mockMainProcess: true, networkDown: true })
    try {
      await window.locator('nav a[href="#/settings"]').click()
      await window.locator('#lang-select').selectOption(lang)
      await window.locator('nav a[href="#/"]').click()

      await window.locator('.mediumPlayBtn').click()
      await window.locator('nav a[href="#/notification"]').click()

      const notification = window.locator('.notification-container .notification-content', {
        hasText: message
      })
      await expect(notification).toBeVisible({ timeout: 45_000 })
      await expect(notification.locator('.action-btn')).toBeVisible()
      const page = await window.locator('body').innerText()
      expect(page).not.toMatch(/getaddrinfo|ENOTFOUND|EAI_AGAIN/)
      expect(page).not.toMatch(/\b[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|net|org|io|eu)\b/)
      await expect(window.locator('.progress-container')).toBeHidden()
      // The toast slides in for 1 s.
      await window.waitForTimeout(1200)
      await shot(window, `network-down-${lang}`)
    } finally {
      await app.close()
    }
  })
}
