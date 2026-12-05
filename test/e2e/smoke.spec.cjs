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
    await expect(window.locator('#lang-select')).toBeVisible()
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
    await run.window.locator('#theme-select').selectOption('light')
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
    await run.window.locator('#lang-select').selectOption('fr')
    await expect(run.window.locator('#page-title')).toHaveText(/Paramètres/)
  } finally {
    await run.app.close()
  }

  run = await launchApp(workDir)
  try {
    await run.window.locator('nav a[href="#/settings"]').click()
    await expect(run.window.locator('#page-title')).toHaveText(/Paramètres/)
    await expect(run.window.locator('#lang-select')).toHaveValue('fr')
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
