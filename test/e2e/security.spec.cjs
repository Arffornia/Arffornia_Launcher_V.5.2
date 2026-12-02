// Security posture of the built launcher: renderer isolation, external links, IPC surface.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test, expect } = require('@playwright/test')
const { APP_DIR, launchApp } = require('./launch.cjs')

let workDir
test.beforeEach(() => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-e2e-'))
})
test.afterEach(() => {
  fs.rmSync(workDir, { recursive: true, force: true })
})

/** Replace shell.openExternal in the main process and record what the app asks to open. */
async function recordOpenExternal(app) {
  await app.evaluate(({ shell }) => {
    globalThis.__opened = []
    shell.openExternal = async (url) => {
      globalThis.__opened.push(url)
    }
  })
  return () => app.evaluate(() => globalThis.__opened)
}

test('there is no remote module and no Electron object in the page', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    const page = await window.evaluate(() => ({
      remote: typeof window.remote,
      electron: typeof window.electron,
      require: typeof window.require,
      apiRemote: typeof window.api?.remote
    }))
    expect(page).toEqual({
      remote: 'undefined',
      electron: 'undefined',
      require: 'undefined',
      apiRemote: 'undefined'
    })

    const mainSide = await app.evaluate((electron) => ({
      remote: typeof electron.remote,
      enableRemoteModule:
        electron.BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences()
          .enableRemoteModule ?? false
    }))
    expect(mainSide).toEqual({ remote: 'undefined', enableRemoteModule: false })
  } finally {
    await app.close()
  }
})

test('window.open of an allowed host opens the system browser, other URLs open nothing', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    const opened = await recordOpenExternal(app)
    const windowCount = app.windows().length

    await window.evaluate(() => {
      window.open('https://discord.gg/CWH6w67')
      window.open('https://evil.example/phish')
      window.open('file:///etc/passwd')
      window.open('javascript:alert(1)')
    })

    await expect.poll(opened).toEqual(['https://discord.gg/CWH6w67'])
    expect(app.windows()).toHaveLength(windowCount)
  } finally {
    await app.close()
  }
})

test('the main window refuses to navigate away from the launcher page', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    const before = window.url()

    await window.evaluate(() => {
      window.location.href = 'https://evil.example/'
    })
    await window.waitForTimeout(500)

    expect(window.url()).toBe(before)
  } finally {
    await app.close()
  }
})

test('openWebsite only opens allow-listed hosts', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    const opened = await recordOpenExternal(app)

    await window.evaluate(async () => {
      await window.api.openWebsite('https://modrinth.com/shaders')
      await window.api.openWebsite('https://evil.example/')
      await window.api.openWebsite('file:///etc/passwd')
    })

    expect(await opened()).toEqual(['https://modrinth.com/shaders'])
  } finally {
    await app.close()
  }
})

test('window.api exposes only named functions, no generic IPC', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    const members = await window.evaluate(() =>
      Object.entries(window.api).map(([name, value]) => [name, typeof value])
    )

    expect(members.filter(([, type]) => type !== 'function')).toEqual([])
    const names = members.map(([name]) => name)
    for (const generic of ['invoke', 'send', 'on', 'ipcRenderer', 'require']) {
      expect(names).not.toContain(generic)
    }
  } finally {
    await app.close()
  }
})

test('every channel the preload invokes has a main-process handler', () => {
  const preload = fs.readFileSync(path.join(APP_DIR, 'src/preload/index.js'), 'utf8')
  const invoked = [...preload.matchAll(/ipcRenderer\.invoke\('([^']+)'/g)].map((m) => m[1])

  const mainDir = path.join(APP_DIR, 'src/main')
  const sources = fs
    .readdirSync(mainDir, { recursive: true })
    .filter((file) => file.endsWith('.js'))
    .map((file) => fs.readFileSync(path.join(mainDir, file), 'utf8'))
    .join('\n')
  const handled = new Set([...sources.matchAll(/handle\(\s*'([^']+)'/g)].map((m) => m[1]))

  expect(invoked.length).toBeGreaterThan(20)
  expect(invoked.filter((channel) => !handled.has(channel))).toEqual([])
})

test('IPC calls from a page that is not the launcher are rejected', async () => {
  const { app } = await launchApp(workDir)
  try {
    const opened = app.waitForEvent('window')
    await app.evaluate(
      ({ BrowserWindow }, { page, preload }) => {
        const win = new BrowserWindow({
          show: false,
          webPreferences: { preload, sandbox: true, contextIsolation: true }
        })
        win.loadURL(page)
      },
      {
        page: 'data:text/html,<title>rogue</title>',
        preload: path.join(APP_DIR, 'out/preload/index.js')
      }
    )
    const rogue = await opened
    await rogue.waitForLoadState('domcontentloaded')

    const outcome = await rogue.evaluate(async () => {
      try {
        return { resolved: await window.api.getUserName() }
      } catch (err) {
        return { rejected: String(err) }
      }
    })

    expect(outcome.rejected).toContain('untrusted sender')
  } finally {
    await app.close()
  }
})
