// Smoke and security checks on the built launcher (out/), with every remote endpoint mocked.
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

test('boots and renders Home from mocked endpoints', async () => {
  const { app, window, errors, unexpected } = await launchApp(workDir)
  try {
    await expect(window).toHaveTitle('Arffornia Launcher')
    await expect(window.locator('.lb-play')).toBeEnabled()
    await expect(window.locator('.home-post').getByText('News Item')).toBeAttached()
    await expect(window.locator('.lh-item').getByText('Newest Item')).toBeAttached()
    await window.getByRole('button', { name: 'Deals of the week' }).click()
    await expect(window.locator('.lh-item').getByText('Sale Item')).toBeAttached()
    await window.getByRole('button', { name: 'Best sellers' }).click()
    await expect(window.locator('.lh-item').getByText('Best Seller Item')).toBeAttached()
    await expect(window.locator('.home-pl__plate').getByText('PlayerOne')).toBeAttached()
    await expect(window.locator('.lh-friends li').getByText('PlayerOne')).toBeAttached()
    await expect(window.locator('.lf-srv__on')).toHaveText('1 / 100')
    await shot(window, 'home')
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  } finally {
    await app.close()
  }
})

test('navigates across the main routes', async () => {
  const { app, window, errors } = await launchApp(workDir)
  try {
    await window.locator('nav a[href="#/settings"]').click()
    await expect(window.locator('#page-title')).toBeVisible()
    await expect(window.locator('[data-lang="fr"]')).toBeVisible()
    await shot(window, 'settings')

    for (const [href, name] of [
      ['/stages', 'stages'],
      ['/notification', 'notifications'],
      ['/shaders', 'shaders'],
      ['/', null]
    ]) {
      await window.locator(`nav a[href="#${href}"]`).click()
      await expect(window).toHaveURL(new RegExp(`#${href.replace('/', '\\/')}$`))
      if (name) await shot(window, name)
    }
    await expect(window.locator('.lb-play')).toBeVisible()

    await window.locator('a.home-pl__plate[href="#/profile/PlayerOne"]').click()
    await expect(window).toHaveURL(/#\/profile\/PlayerOne$/)
    await shot(window, 'profile')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('the background goes full screen and comes back with Escape', async () => {
  const { app, window, errors } = await launchApp(workDir)
  try {
    const frame = window.locator('.lf')
    await window.locator('.lf-top [data-bg="full"]').click()
    await expect(frame).toHaveClass(/is-full/)
    await expect(window.locator('.lf-full__bar')).toBeVisible()
    await window.keyboard.press('Escape')
    await expect(frame).not.toHaveClass(/is-full/)
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('theme choice applies and persists across restarts', async () => {
  let run = await launchApp(workDir)
  try {
    await run.window.locator('nav a[href="#/settings"]').click()
    await run.window.locator('[data-theme-choice="light"]').click()
    await expect(run.window.locator('html')).toHaveAttribute('data-theme', 'light')
  } finally {
    await run.app.close()
  }

  run = await launchApp(workDir)
  try {
    await expect(run.window.locator('html')).toHaveAttribute('data-theme', 'light')
  } finally {
    await run.app.close()
  }
})

test('language choice persists across restarts', async () => {
  let run = await launchApp(workDir)
  try {
    await run.window.locator('nav a[href="#/settings"]').click()
    await run.window.locator('[data-lang="fr"]').click()
    await expect(run.window.locator('#page-title')).toHaveText('Tes réglages')
  } finally {
    await run.app.close()
  }

  run = await launchApp(workDir)
  try {
    await run.window.locator('nav a[href="#/settings"]').click()
    await expect(run.window.locator('#page-title')).toHaveText('Tes réglages')
    await expect(run.window.locator('[data-lang="fr"]')).toHaveAttribute('aria-pressed', 'true')
  } finally {
    await run.app.close()
  }
})

test('allocated RAM persists across restarts', async () => {
  let run = await launchApp(workDir)
  try {
    await run.window.locator('nav a[href="#/settings"]').click()
    await expect(run.window.locator('#ram-select')).toBeVisible()
    await run.window.locator('#ram-select').selectOption('2')
  } finally {
    await run.app.close()
  }

  run = await launchApp(workDir)
  try {
    await run.window.locator('nav a[href="#/settings"]').click()
    await expect(run.window.locator('#ram-select')).toHaveValue('2')
  } finally {
    await run.app.close()
  }
})

test('a new install preselects 6 GB and keeps the launcher open while playing', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    await window.locator('nav a[href="#/settings"]').click()

    await expect(window.locator('#ram-select')).toHaveValue(/^[1-6]$/)
    const max = await window.locator('#ram-select option').count()
    await expect(window.locator('#ram-select')).toHaveValue(String(Math.min(6, max)))
    await expect(window.locator('#keep-open')).toBeChecked()
  } finally {
    await app.close()
  }
})

test('game, display and background settings save at once and persist', async () => {
  let run = await launchApp(workDir)
  try {
    const { window } = run
    await window.locator('nav a[href="#/settings"]').click()
    await window.locator('#keep-open').click()
    await expect(window.locator('#keep-open').locator('xpath=..').locator('.ls-saved')).toHaveClass(
      /is-on/
    )
    await window.locator('[data-scene="mill"]').click()
    await expect(window.locator('[data-scene="mill"]')).toHaveAttribute('aria-checked', 'true')
    await window.locator('#animations').click()
    await expect(window.locator('.lf')).toHaveClass(/is-still/)
    await expect(window.locator('#slideshow')).toBeDisabled()
    await expect(window.locator('.lf-scene-layer video')).toHaveCount(0)
  } finally {
    await run.app.close()
  }

  run = await launchApp(workDir)
  try {
    const { window } = run
    await expect(window.locator('.lf')).toHaveClass(/is-still/)
    await window.locator('nav a[href="#/settings"]').click()
    await expect(window.locator('#keep-open')).not.toBeChecked()
    await expect(window.locator('#animations')).not.toBeChecked()
    await expect(window.locator('[data-scene="mill"]')).toHaveAttribute('aria-checked', 'true')
  } finally {
    await run.app.close()
  }
})

test('renderer has no Node.js access and only the curated API', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    const probe = await window.evaluate(() => ({
      require: typeof window.require,
      process: typeof window.process,
      electron: typeof window.electron,
      api: typeof window.api,
      ipcRenderer: typeof window.api?.ipcRenderer
    }))
    expect(probe).toEqual({
      require: 'undefined',
      process: 'undefined',
      electron: 'undefined',
      api: 'object',
      ipcRenderer: 'undefined'
    })

    const webPreferences = await app.evaluate(({ BrowserWindow }) => {
      const prefs = BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences()
      return {
        sandbox: prefs.sandbox,
        contextIsolation: prefs.contextIsolation,
        nodeIntegration: prefs.nodeIntegration,
        webSecurity: prefs.webSecurity
      }
    })
    expect(webPreferences).toEqual({
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true
    })
  } finally {
    await app.close()
  }
})

test('a Content-Security-Policy is set', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    const csp = await window
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content')
    expect(csp).toContain("script-src 'self'")
  } finally {
    await app.close()
  }
})
