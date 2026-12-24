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

async function openSplash(lang) {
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
    { page: SPLASH_PAGE, query: { lang, mc: '1.21.1', neoforge: '21.1.172' } }
  )
  const splash = await opened
  const errors = []
  splash.on('pageerror', (err) => errors.push(String(err)))
  await splash.waitForLoadState('domcontentloaded')
  return { splash, errors }
}

const loopIsPlaying = (page, selector) =>
  page.waitForFunction((css) => {
    const video = document.querySelector(css)
    return video?.videoWidth > 0 && video.currentTime > 0.2 && !video.paused
  }, selector)

for (const [lang, stage, card] of [
  ['en', 'Starting Java & NeoForge', 'Did you know?'],
  ['fr', 'Démarrage de Java et NeoForge', 'Le savais-tu ?']
]) {
  test(`splash plays the assembly line and shows the ${lang} boot stage`, async () => {
    const { splash, errors } = await openSplash(lang)

    await loopIsPlaying(splash, '#scene video')
    await loopIsPlaying(splash, '.dyk .view video')
    await expect(splash.locator('.stage')).toHaveText(stage)
    await expect(splash.locator('.dyk .label')).toHaveText(card)

    await splash.screenshot({ path: test.info().outputPath(`splash.${lang}.png`) })
    expect(errors).toEqual([])
  })
}

test('splash holds still pictures when the player asks for less motion', async () => {
  const { splash, errors } = await openSplash('en')

  await splash.emulateMedia({ reducedMotion: 'reduce' })
  await splash.reload()

  await splash.waitForFunction(() => document.querySelector('#scene img')?.naturalWidth > 0)
  await expect(splash.locator('video')).toHaveCount(0)
  await expect(splash.locator('.dyk .view img')).toHaveCount(3)
  const card = splash.locator('.dyk .view img').first()
  await expect(card).toHaveAttribute('style', /opacity/)
  await expect(card).not.toHaveAttribute('style', /scale/)
  expect(errors).toEqual([])
})
