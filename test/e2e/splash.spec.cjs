// The launch splash page (spec 007 item 9) on the built app, without starting the game.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test, expect, _electron: electron } = require('@playwright/test')
const { mockRemoteEndpoints } = require('./fixtures.cjs')

const APP_DIR = path.resolve(__dirname, '../..')
const SPLASH_PAGE = path.join(APP_DIR, 'out/renderer/splash/index.html')

let workDir
let app
test.beforeEach(async () => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-e2e-'))
  app = await electron.launch({
    args: ['--no-sandbox', APP_DIR],
    cwd: workDir,
    env: { ...process.env, XDG_DATA_HOME: workDir, LOCALAPPDATA: workDir, NODE_ENV: 'production' }
  })
  const mainWindow = await app.firstWindow()
  await mockRemoteEndpoints(mainWindow)
})
test.afterEach(async () => {
  await app.close()
  fs.rmSync(workDir, { recursive: true, force: true })
})

async function openSplash(query) {
  const opened = app.waitForEvent('window')
  await app.evaluate(
    ({ BrowserWindow }, { page, query }) => {
      const win = new BrowserWindow({
        width: 854,
        height: 480,
        frame: false,
        webPreferences: { sandbox: true, contextIsolation: true }
      })
      win.loadFile(page, { query })
    },
    { page: SPLASH_PAGE, query }
  )
  const splash = await opened
  const errors = []
  splash.on('pageerror', (err) => errors.push(String(err)))
  await splash.waitForLoadState('domcontentloaded')
  return { splash, errors }
}

const pictureOf = (page, id) =>
  page.waitForFunction((css) => document.querySelector(css)?.naturalWidth > 0, id)

for (const [lang, eyebrow, stage, tagline] of [
  [
    'en',
    'Modded Minecraft · Season 5',
    'Starting Java & NeoForge',
    'Progression that keeps every mod worth playing.'
  ],
  [
    'fr',
    'Minecraft moddé · Saison 5',
    'Démarrage de Java et NeoForge',
    'Une progression qui donne un rôle à chaque mod.'
  ]
]) {
  test(`splash shows the game's loading screen in ${lang}`, async () => {
    const { splash, errors } = await openSplash({ lang, place: 'mill', line: '' })

    await pictureOf(splash, '#place')
    await pictureOf(splash, '#brand')
    await expect(splash.locator('#place')).toHaveAttribute('src', /mill/)
    await expect(splash.locator('#eyebrow')).toHaveText(eyebrow)
    await expect(splash.locator('#stage')).toHaveText(stage)
    await expect(splash.locator('#line')).toHaveText(tagline)

    await splash.screenshot({ path: test.info().outputPath(`splash.${lang}.png`) })
    expect(errors).toEqual([])
  })
}

test('splash writes a long line of the day smaller, as plain text', async () => {
  const line = `<b>${'Bring snacks, the factory can wait. '.repeat(4).slice(0, 113)}</b>`

  const { splash, errors } = await openSplash({ lang: 'en', place: 'nowhere', line })

  await expect(splash.locator('#line')).toHaveText(line)
  await expect(splash.locator('#line')).toHaveClass(/is-long/)
  await expect(splash.locator('#place')).toHaveAttribute('src', /line/)
  expect(errors).toEqual([])
})
