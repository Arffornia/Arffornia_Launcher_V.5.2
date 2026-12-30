// The saved Microsoft session, through Electron's real safeStorage. --password-store=basic (launch.cjs)
// makes Chromium use its fixed key, so the keyring of the machine is never touched.
const crypto = require('crypto')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test, expect } = require('@playwright/test')
const { launchApp } = require('./launch.cjs')

test.skip(process.platform !== 'linux', 'the fixed key only exists on Linux')

const NEW_SESSION = 'e2e-refresh-token'

let workDir, settingsFile
test.beforeEach(() => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-e2e-'))
  settingsFile = path.join(workDir, 'arffornia', 'game', 'launcherOptions.json')
  fs.mkdirSync(path.dirname(settingsFile), { recursive: true })
})
test.afterEach(() => {
  fs.rmSync(workDir, { recursive: true, force: true })
})

// The format safeStorage.encryptString() of the older launchers wrote: tag, then AES-128-CBC.
const fixedKey = crypto.pbkdf2Sync('peanuts', 'saltysalt', 1, 16, 'sha1')
const iv = Buffer.alloc(16, ' ')
function encryptLikeOlderLaunchers(value) {
  const cipher = crypto.createCipheriv('aes-128-cbc', fixedKey, iv)
  const encrypted = Buffer.concat([Buffer.from('v10'), cipher.update(value), cipher.final()])
  return `enc:v1:${encrypted.toString('base64')}`
}
function decryptSaved(saved) {
  const encrypted = Buffer.from(saved.slice('enc:v1:'.length), 'base64').subarray(3)
  const decipher = crypto.createDecipheriv('aes-128-cbc', fixedKey, iv)
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString()
}

const writeSession = (saved) =>
  fs.writeFileSync(settingsFile, JSON.stringify({ lang: 'en', 'refresh-token': saved }))
const readSettings = () => JSON.parse(fs.readFileSync(settingsFile, 'utf8'))
const usedSessions = (app) => app.evaluate(() => globalThis.e2eRefreshTokens)
const signIn = (window) => window.evaluate(() => window.api.loginMSNoReAsk())

test('a session in the format of the older API opens, and is saved again after the sign-in', async () => {
  writeSession(encryptLikeOlderLaunchers('session-of-an-older-launcher'))
  const { app, window } = await launchApp(workDir, { mockMainProcess: true })
  try {
    expect(await signIn(window)).toBe(true)

    expect((await usedSessions(app))[0]).toBe('session-of-an-older-launcher')
    // The sign-in does not wait for the save.
    await expect.poll(() => decryptSaved(readSettings()['refresh-token'])).toBe(NEW_SESSION)
  } finally {
    await app.close()
  }
})

test('a corrupted session asks for a new sign-in and keeps the settings', async () => {
  writeSession(`enc:v1:${Buffer.from('v10 not really encrypted').toString('base64')}`)
  const { app, window, errors } = await launchApp(workDir, { mockMainProcess: true })
  try {
    expect(await signIn(window)).toBe(false)

    expect(await usedSessions(app)).toEqual([])
    expect(readSettings().lang).toBe('en')
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('closing the launcher during a sign-in still saves the session', async () => {
  const first = await launchApp(workDir, { mockMainProcess: true })
  await first.app.evaluate(({ safeStorage }) => {
    const encrypt = safeStorage.encryptStringAsync.bind(safeStorage)
    safeStorage.encryptStringAsync = async (value) => {
      globalThis.e2eIsEncrypting = true
      await new Promise((resolve) => setTimeout(resolve, 1000))
      return encrypt(value)
    }
  })
  first.window.evaluate(() => window.api.loginMS()).catch(() => {})
  await expect.poll(() => first.app.evaluate(() => globalThis.e2eIsEncrypting)).toBe(true)

  await first.app.close()

  expect(decryptSaved(readSettings()['refresh-token'])).toBe(NEW_SESSION)
  const second = await launchApp(workDir, { mockMainProcess: true })
  try {
    expect(await signIn(second.window)).toBe(true)
  } finally {
    await second.app.close()
  }
})
