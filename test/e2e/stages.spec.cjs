// The Paliers page embeds the website's progression viewer in a webview. Its session is served by
// mainProcessMocks.cjs; Microsoft login is faked there too.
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
  delete process.env.E2E_SITE
})

/** Runs `code` in the webview's page, from the main process. */
function inViewer(app, code) {
  return app.evaluate(async ({ webContents }, js) => {
    const guest = webContents.getAllWebContents().find((w) => w.getType() === 'webview')
    return guest ? { url: guest.getURL(), value: await guest.executeJavaScript(js) } : null
  }, code)
}

test('shows the website viewer of the signed-in player, sandboxed', async () => {
  const { app, window, errors, unexpected } = await launchApp(workDir, { mockMainProcess: true })
  try {
    await window.locator('nav a[href="#/stages"]').click()
    const signIn = window.getByRole('button', { name: 'Sign in' })
    await expect(signIn).toBeVisible()
    await shot(window, 'stages-signed-out')

    await signIn.click()

    await expect(window.locator('.lst-view')).toHaveAttribute('data-state', 'ready')
    await expect(window.locator('webview')).toHaveAttribute(
      'src',
      'https://arffornia.com/progression/E2EPlayer?embed=launcher&theme=dark&locale=en'
    )
    const page = await inViewer(app, 'typeof window.api + "/" + typeof require')
    expect(page.value).toBe('undefined/undefined')
    await shot(window, 'stages')

    await inViewer(app, 'document.getElementById("out").click()')
    await window.waitForTimeout(300)
    expect((await inViewer(app, '1')).url).toMatch(/\/progression\/E2EPlayer\?/)
    expect(await app.evaluate(() => globalThis.e2eOpenedExternal)).toEqual([
      'https://arffornia.com/shop'
    ])
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  } finally {
    await app.close()
  }
})

test('offers a retry when the website is down', async () => {
  process.env.E2E_SITE = 'down'
  const { app, window } = await launchApp(workDir, { mockMainProcess: true })
  try {
    await window.locator('nav a[href="#/stages"]').click()
    await window.getByRole('button', { name: 'Sign in' }).click()

    await expect(window.locator('.lst-view')).toHaveAttribute('data-state', 'error')
    await expect(window.getByRole('button', { name: 'Try again' })).toBeVisible()
    await shot(window, 'stages-error')
  } finally {
    await app.close()
  }
})
