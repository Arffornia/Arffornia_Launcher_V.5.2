// The crash report dialog in the built launcher: the main process announces a crash on the
// `crashDetected` channel, the player ignores or sends it. CRASH_SHOTS_DIR=<dir> saves screenshots.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test, expect, _electron: electron } = require('@playwright/test')
const { mockRemoteEndpoints } = require('./fixtures.cjs')

const APP_DIR = path.resolve(__dirname, '../..')

async function launchApp(workDir) {
  const app = await electron.launch({
    args: ['--no-sandbox', `--user-data-dir=${path.join(workDir, 'electron')}`, APP_DIR],
    cwd: workDir,
    env: { ...process.env, XDG_DATA_HOME: workDir, LOCALAPPDATA: workDir, NODE_ENV: 'production' }
  })
  const window = await app.firstWindow()
  await mockRemoteEndpoints(window)
  await window.reload()
  await window.waitForLoadState('domcontentloaded')
  await expect(window.locator('.lb-play')).toBeVisible()
  return { app, window }
}

async function announceCrash(app, info) {
  await app.evaluate(({ BrowserWindow }, data) => {
    BrowserWindow.getAllWindows()[0].webContents.send('crashDetected', data)
  }, info)
}

async function chooseLanguage(window, lang) {
  await window.locator('nav a[href="#/settings"]').click()
  await window.locator(`[data-lang="${lang}"]`).click()
  await window.locator('nav a[href="#/"]').click()
  await expect(window.locator('.lb-play')).toBeVisible()
}

async function shot(window, name) {
  if (!process.env.CRASH_SHOTS_DIR) return
  await window.waitForTimeout(400)
  await window.screenshot({ path: path.join(process.env.CRASH_SHOTS_DIR, `${name}.png`) })
}

let workDir
test.beforeEach(() => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-e2e-'))
})
test.afterEach(() => {
  fs.rmSync(workDir, { recursive: true, force: true })
})

for (const [lang, question, ignore] of [
  ['fr', 'Le jeu a planté. Envoyer le rapport à l’équipe ?', 'Ignorer'],
  ['en', 'The game crashed. Send the report to the team?', 'Ignore']
]) {
  test(`asks in ${lang} whether to send the report after a crash, and closes on ignore`, async () => {
    const { app, window } = await launchApp(workDir)
    try {
      await chooseLanguage(window, lang)

      await announceCrash(app, { exitCode: -1, hasCrashReport: true })

      const dialog = window.getByRole('dialog')
      await expect(dialog.locator('.crash-question')).toHaveText(question)
      await dialog.locator('textarea').fill(lang === 'fr' ? 'J’ai ouvert le livre de quêtes' : '')
      await shot(window, `launcher-modal-${lang}`)
      await dialog.getByRole('button', { name: ignore }).click()
      await expect(dialog).toHaveCount(0)
    } finally {
      await app.close()
    }
  })
}
