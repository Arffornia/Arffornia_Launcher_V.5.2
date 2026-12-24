// Real launch smoke: runs launchMC() against a live environment (default: the Test slot) with a
// fresh data root, an offline Minecraft profile and the game on the current display. Only the
// Electron pieces are stubbed (window, splash, IPC, saved settings, Microsoft login).
// Run it with `make smoke` (tools/launch-smoke.sh), never in CI: it downloads several GB.
//
// SMOKE_DNS_FAULT_MS=5000 makes every DNS lookup of the launcher process fail with ENOTFOUND for
// the first 5 s, like the incident of 2026-11-29, to prove the launch recovers.
// SMOKE_DNS_FAULT_HOSTS=test.arffornia.com limits the fault to those hosts (cached pack check).
//
// SMOKE_PACK_CONFIG_URL=http://127.0.0.1:8099/config/ takes the pack from another Provisioning
// `config/` folder, for example a local checkout served by a static file server.
//
// SMOKE_FORCE_CRASH=1 then holds F3+C for 10 s (vanilla debug crash, needs xdotool) and checks the
// launcher detects the crash. With SMOKE_CRASH_SITE_TOKEN (a Sanctum token of a website user of
// the environment) the report is also sent: the offline profile has no Microsoft token, so only
// the token exchange is replaced by that token.
import dns from 'dns'
import fs from 'fs'
import path from 'path'
import { execFileSync } from 'child_process'
import { describe, expect, it, vi } from 'vitest'
import { withNetRetry } from '../../src/main/netRetry'

const ROOT = process.env.XDG_DATA_HOME
const LOG = process.env.SMOKE_LOG
const ENVIRONMENT = process.env.SMOKE_ENV || 'slot'
const TITLE_TIMEOUT_MS = Number(process.env.SMOKE_TITLE_TIMEOUT_MS || 20 * 60_000)
const DNS_FAULT_MS = Number(process.env.SMOKE_DNS_FAULT_MS || 0)
const DNS_FAULT_HOSTS = (process.env.SMOKE_DNS_FAULT_HOSTS || '').split(',').filter(Boolean)
// Logged by ModernFix (in the pack) when the title screen is shown for the first time.
const TITLE_MARKERS = (process.env.SMOKE_TITLE_MARKER || 'seconds to start').split('|')

const h = vi.hoisted(() => ({ lines: [], waiters: [], notifications: [], sent: [] }))

function record(level, message) {
  const line = `[${new Date().toISOString()}] [${level}] ${String(message).trimEnd()}`
  h.lines.push(line)
  if (process.env.SMOKE_LOG) fs.appendFileSync(process.env.SMOKE_LOG, `${line}\n`)
  for (const w of [...h.waiters]) w(line)
}

vi.mock('../../src/main/index.js', () => ({
  logger: {
    info: (m) => record('INFO', m),
    warn: (m) => record('WARN', m),
    error: (m) => record('ERROR', m),
    debug: (m) => record('DEBUG', m)
  },
  addNotification: (key, type, params = {}, options = {}) => {
    h.notifications.push({ key, type, params, options })
    record('NOTIFY', `[${type}] ${key} ${JSON.stringify(params)} ${JSON.stringify(options)}`)
  },
  getMainWindow: () => ({
    webContents: {
      send: (channel, data) => {
        h.sent.push({ channel, data })
        record('IPC', `${channel} ${JSON.stringify(data)}`)
      }
    }
  })
}))
vi.mock('../../src/main/ipc', () => ({ handle: () => {} }))
vi.mock('../../src/main/launchSplash', () => ({
  openLaunchSplash: () => ({ watch: () => {}, hide: () => {} })
}))
vi.mock('../../src/main/user', () => ({ default: { getLang: () => 'fr' } }))
vi.mock('../../src/main/ipcHandlers/nexusSaverHandler', () => ({
  saver: { load: async () => process.env.SMOKE_RAM_GB || '6' }
}))
vi.mock('../../src/main/msAuthManager', async () => {
  const { Authenticator } = await import('minecraft-launcher-core')
  return { launchMSAuth: async () => Authenticator.getAuth('ArfSmoke') }
})
vi.mock('../../src/main/launcherSettings', async (importOriginal) => {
  const { environmentConfig } = await import('../../src/shared/channel')
  const { launcherSettings } = await importOriginal()
  const env = environmentConfig(process.env.SMOKE_ENV || 'slot')
  return {
    launcherSettings: {
      ...launcherSettings,
      ENVIRONMENT: env,
      ARFFORNIA_API_ENDPOINT: env.api,
      PACK_CONFIG_URL: process.env.SMOKE_PACK_CONFIG_URL || env.packConfig
    }
  }
})

// Nexus_Java 1.0.5 asks Azul for `os=linux` and keeps the first result, which is now a musl CRaC
// JRE that cannot start on glibc (fix belongs in Nexus_Java). Until then the smoke installs the
// glibc JRE where Nexus_Java looks for it, so the rest of the launch can be exercised.
const GLIBC_JRE_QUERY =
  'https://api.azul.com/metadata/v1/zulu/packages/?java_version=21&os=linux-glibc&arch=x64' +
  '&java_package_type=jre&javafx_bundled=false&crac_supported=false&support_term=lts' +
  '&latest=true&archive_type=tar.gz&page=1&page_size=1'

async function stageGlibcJre(javaDir) {
  const target = path.join(javaDir, 'java_21')
  const java = path.join(target, 'bin', 'java')
  if (fs.existsSync(java)) {
    try {
      execFileSync(java, ['-version'], { stdio: 'pipe' })
      return
    } catch {
      record('SMOKE', `existing JRE at ${target} does not run, replacing it`)
    }
  }
  const get = (url) =>
    withNetRetry(() => fetch(url), { url, logger: { warn: (m) => record('WARN', m) } })
  const [pkg] = await (await get(GLIBC_JRE_QUERY)).json()
  fs.rmSync(target, { recursive: true, force: true })
  fs.mkdirSync(javaDir, { recursive: true })
  const archive = path.join(javaDir, pkg.name)
  fs.writeFileSync(archive, Buffer.from(await (await get(pkg.download_url)).arrayBuffer()))
  execFileSync('tar', ['-xzf', archive, '-C', javaDir])
  fs.renameSync(path.join(javaDir, pkg.name.replace(/\.tar\.gz$/, '')), target)
  fs.rmSync(archive)
  record('SMOKE', `staged glibc JRE ${pkg.name} (Nexus_Java musl workaround)`)
}

function installDnsFault(ms) {
  const until = Date.now() + ms
  const realLookup = dns.lookup
  dns.lookup = function (hostname, options, callback) {
    const cb = typeof options === 'function' ? options : callback
    if (
      Date.now() < until &&
      (DNS_FAULT_HOSTS.length === 0 || DNS_FAULT_HOSTS.includes(hostname))
    ) {
      const err = Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), {
        code: 'ENOTFOUND',
        errno: -3008,
        syscall: 'getaddrinfo',
        hostname
      })
      record('FAULT', `DNS lookup of ${hostname} failed (simulated)`)
      return process.nextTick(cb, err)
    }
    return realLookup.apply(this, arguments)
  }
}

function waitForLine(predicate, timeoutMs) {
  return new Promise((resolve, reject) => {
    const found = h.lines.find(predicate)
    if (found) return resolve(found)
    const timer = setTimeout(() => {
      h.waiters.splice(h.waiters.indexOf(waiter), 1)
      reject(new Error(`no matching game log line within ${timeoutMs} ms`))
    }, timeoutMs)
    const waiter = (line) => {
      if (!predicate(line)) return
      clearTimeout(timer)
      h.waiters.splice(h.waiters.indexOf(waiter), 1)
      resolve(line)
    }
    h.waiters.push(waiter)
  })
}

async function forceCrashAndReport() {
  const closed = waitForLine((l) => l.includes('Game closed'), 120_000)
  // The game window takes keyboard focus on the private display; key names are X keysyms.
  execFileSync('xdotool', ['mousemove', '200', '200'])
  execFileSync('xdotool', ['keydown', 'F3', 'keydown', 'c'])
  await new Promise((r) => setTimeout(r, 11_000))
  execFileSync('xdotool', ['keyup', 'c', 'keyup', 'F3'])
  record('SMOKE', `closed: ${await closed}`)
  const crash = h.sent.find((s) => s.channel === 'crashDetected')
  expect(crash, 'the launcher offers to send a crash report').toBeTruthy()
  expect(crash.data.hasCrashReport).toBe(true)

  const siteToken = process.env.SMOKE_CRASH_SITE_TOKEN
  if (!siteToken) return
  const realFetch = globalThis.fetch
  globalThis.fetch = (url, init) =>
    String(url).endsWith('/auth/token/ms')
      ? Promise.resolve(new Response(JSON.stringify({ token: siteToken }), { status: 200 }))
      : realFetch(url, init)
  try {
    const { submitPendingCrash } = await import('../../src/main/minecraftManager')
    const sent = await submitPendingCrash('Smoke test: forced F3+C crash (Arffornia/docs#65)')
    record('SMOKE', `crash report sent: ${sent}`)
    expect(sent).toBe(true)
  } finally {
    globalThis.fetch = realFetch
  }
}

describe(`launch smoke (${ENVIRONMENT})`, () => {
  it('reaches the title screen', { timeout: TITLE_TIMEOUT_MS + 60 * 60_000 }, async () => {
    expect(ROOT, 'XDG_DATA_HOME must point at a temporary data root').toMatch(/smoke/)
    const { launcherSettings } = await import('../../src/main/launcherSettings')
    if (process.platform === 'linux') await stageGlibcJre(launcherSettings.JAVA_DIR)
    // A fresh options.txt opens the accessibility onboarding screen instead of the title screen.
    const options = path.join(launcherSettings.GAME_DIR, 'options.txt')
    if (!fs.existsSync(options)) {
      fs.mkdirSync(launcherSettings.GAME_DIR, { recursive: true })
      fs.writeFileSync(options, 'onboardAccessibility:false\n')
    }
    if (DNS_FAULT_MS > 0) installDnsFault(DNS_FAULT_MS)
    record(
      'SMOKE',
      `game dir ${launcherSettings.GAME_DIR}, pack config ${launcherSettings.PACK_CONFIG_URL}`
    )
    expect(launcherSettings.GAME_DIR.startsWith(ROOT)).toBe(true)

    const { launchMC, gameIsRunning } = await import('../../src/main/minecraftManager')
    await launchMC()
    record('SMOKE', `launchMC returned, game running: ${gameIsRunning()}`)
    expect(h.notifications.filter((n) => n.type === 'error')).toEqual([])
    expect(gameIsRunning()).toBe(true)

    const closed = waitForLine((l) => l.includes('Game closed'), TITLE_TIMEOUT_MS).then(() => {
      throw new Error('the game closed before the title screen')
    })
    const title = waitForLine((l) => TITLE_MARKERS.some((m) => l.includes(m)), TITLE_TIMEOUT_MS)
    const line = await Promise.race([title, closed])
    record('SMOKE', `PASS title screen marker: ${line}`)

    if (process.env.DISPLAY && process.env.SMOKE_SCREENSHOT) {
      // Give the overlay time to fade out, then keep a picture of what the player would see.
      await new Promise((r) => setTimeout(r, 5000))
      try {
        execFileSync('import', ['-window', 'root', process.env.SMOKE_SCREENSHOT])
        record('SMOKE', `screenshot ${process.env.SMOKE_SCREENSHOT}`)
      } catch (error) {
        record('SMOKE', `screenshot failed: ${error.message}`)
      }
    }
    if (process.env.SMOKE_FORCE_CRASH) await forceCrashAndReport()

    if (LOG)
      fs.writeFileSync(
        path.join(path.dirname(LOG), 'notifications.json'),
        JSON.stringify(h.notifications, null, 2)
      )
  })
})
