// First run of the INSTALLED launcher on a real Windows, from the installer to the game.
// Run by .github/workflows/windows-first-run.yml (manual, downloads over 1 GB), never by `make test`.
//   node test/windows/firstRun.cjs <screen|game|accent|long-path|locks>
// Env: SETUP_EXE, UPDATE_DIR (a newer installer and its latest.yml), MESA_DIR, OUT_DIR.
//
// Only three things are simulated, all from outside the app: the Microsoft account, the pack choice
// (packs.json answers `demo-launcher`), and OpenGL (Mesa next to the installed Java: no GPU here).
const { execFileSync, spawn } = require('child_process')
const fs = require('fs')
const http = require('http')
const os = require('os')
const path = require('path')
const { _electron: electron } = require('@playwright/test')

const SCENARIO = process.argv[2]
const OUT = path.resolve(process.env.OUT_DIR || 'windows-out', SCENARIO)
const SETUP = process.env.SETUP_EXE
const PACK = process.env.FIRST_RUN_PACK || 'demo-launcher'
const EXE_NAME = 'Arffornia Launcher.exe'
const INSTALL_MS = 25 * 60_000
const GAME_MS = 12 * 60_000
const ACCENT_HOME = 'C:\\Users\\Rémi Test'

const SCENARIOS = {
  screen: {},
  game: {},
  accent: { home: ACCENT_HOME, culture: 'fr-FR', args: ['--lang=fr'] },
  // A redirected profile, much deeper than C:\Users\<20 characters>.
  'long-path': { home: `C:\\Users\\Rémi Test\\${'dossier-tres-long-'.repeat(5)}fin` },
  locks: { locks: true }
}
const scenario = SCENARIOS[SCENARIO]
if (!scenario) throw new Error(`Unknown scenario: ${SCENARIO}`)

fs.mkdirSync(OUT, { recursive: true })
const results = []
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function note(text) {
  const line = `${new Date().toISOString().slice(11, 19)} ${text}`
  console.log(line)
  fs.appendFileSync(path.join(OUT, 'steps.txt'), `${line}\n`)
}

function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail: String(detail) })
  note(`${ok ? 'PASS' : 'FAIL'} ${name}${detail === '' ? '' : `: ${detail}`}`)
}

/** Runs one stage; a failure is recorded and the next stages still run. */
async function stage(name, fn) {
  note(`--- ${name}`)
  try {
    return await fn()
  } catch (error) {
    check(name, false, error?.stack || error)
    desktop('shot', { Out: path.join(OUT, `error-${results.length}.png`) })
  }
}

function powershell(args, options = {}) {
  return execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', ...args], {
    encoding: 'utf8',
    timeout: 60_000,
    ...options
  }).trim()
}

const desktopArgs = (action, params) => [
  '-File',
  path.join(__dirname, 'desktop.ps1'),
  '-Action',
  action,
  ...Object.entries(params).flatMap(([k, v]) => [`-${k}`, String(v)])
]

function desktop(action, params = {}) {
  try {
    return powershell(desktopArgs(action, params))
  } catch (error) {
    note(`desktop ${action} failed: ${String(error.stderr || error.message).slice(0, 300)}`)
    return null
  }
}

const stopFile = path.join(OUT, 'stop')
function desktopInBackground(action, params) {
  return spawn(
    'powershell',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      ...desktopArgs(action, { ...params, Stop: stopFile })
    ],
    { stdio: 'inherit' }
  )
}

let shotNumber = 0
const shotName = (name) => path.join(OUT, `${String(++shotNumber).padStart(2, '0')}-${name}.png`)
const desktopShot = (name) => desktop('shot', { Out: shotName(name) })
async function pageShot(page, name) {
  await page.waitForTimeout(700)
  await page.screenshot({ path: shotName(name) }).catch((e) => note(`no shot ${name}: ${e}`))
}

const env = { ...process.env }
if (scenario.home) {
  env.USERPROFILE = scenario.home
  env.LOCALAPPDATA = path.join(scenario.home, 'AppData', 'Local')
  env.APPDATA = path.join(scenario.home, 'AppData', 'Roaming')
  env.TEMP = env.TMP = path.join(env.LOCALAPPDATA, 'Temp')
  fs.mkdirSync(env.TEMP, { recursive: true })
  fs.mkdirSync(env.APPDATA, { recursive: true })
}
const INSTALL_DIR = scenario.home
  ? path.join(env.LOCALAPPDATA, 'Programs', 'Arffornia Launcher')
  : null
const DATA = path.join(env.LOCALAPPDATA, 'Arffornia')
const GAME = path.join(DATA, 'game')
const LAUNCHER_LOG = path.join(GAME, 'launcher_log.txt')
const GAME_LOG = path.join(GAME, 'logs', 'latest.log')
const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '')

function processes(name) {
  const json = powershell([
    '-Command',
    `@(Get-CimInstance Win32_Process -Filter "Name='${name}'" | Select-Object ProcessId,ExecutablePath,CommandLine) | ConvertTo-Json -Compress`
  ])
  return json ? [JSON.parse(json)].flat() : []
}
const mainProcesses = () => processes(EXE_NAME).filter((p) => !/ --type=/.test(p.CommandLine || ''))
const gameProcesses = () =>
  processes('java.exe')
    .concat(processes('javaw.exe'))
    .filter((p) => (p.ExecutablePath || '').startsWith(DATA))

function uninstallEntry() {
  const json = powershell([
    '-Command',
    `Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -like 'Arffornia Launcher*' } | Select-Object -First 1 DisplayName,DisplayVersion,Publisher,InstallLocation,UninstallString,QuietUninstallString,EstimatedSize,DisplayIcon | ConvertTo-Json -Compress`
  ])
  return json ? JSON.parse(json) : null
}

function installSilently() {
  const started = Date.now()
  // NSIS wants /D last and without quotes, even with spaces in the path.
  execFileSync(SETUP, ['/S', ...(INSTALL_DIR ? [`/D=${INSTALL_DIR}`] : [])], {
    windowsVerbatimArguments: true,
    timeout: 300_000
  })
  note(`silent install: ${Date.now() - started} ms`)
}

async function installWithWizard() {
  spawn(SETUP, [], { detached: true, stdio: 'ignore' }).unref()
  await sleep(8000)
  // "Who is it for", folder, then the copy and the last page: Enter is the default button of each.
  for (let i = 1; i <= 3; i++) {
    desktopShot(`installer-${i}`)
    desktop('keys', { Keys: '{ENTER}' })
    await sleep(i === 2 ? 45_000 : 4000)
  }
  desktopShot('installer-end')
}

function installedExe() {
  const candidates = [
    INSTALL_DIR,
    ...['arffornia-launcher-v.5.2', 'Arffornia Launcher'].map((d) =>
      path.join(process.env.LOCALAPPDATA, 'Programs', d)
    ),
    'C:\\Program Files\\Arffornia Launcher',
    'C:\\Program Files\\arffornia-launcher-v.5.2'
  ].filter(Boolean)
  return candidates.map((d) => path.join(d, EXE_NAME)).find((f) => fs.existsSync(f))
}

function checkInstall() {
  const exe = installedExe()
  check('the app is installed', exe, exe)
  const entry = uninstallEntry()
  check('Windows lists it in the installed apps', entry, JSON.stringify(entry))
  for (const [name, dir] of [
    ['desktop', path.join(os.homedir(), 'Desktop')],
    ['Start menu', path.join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs')]
  ]) {
    const found = fs.existsSync(path.join(dir, 'Arffornia Launcher.lnk'))
    check(`${name} shortcut`, found, dir)
  }
  return exe
}

/** Starts the app like a double-click, without any test hook, and times its window. */
async function startLikeAPlayer(exe) {
  const started = Date.now()
  const child = spawn(exe, scenario.args ?? [], {
    env,
    detached: true,
    stdio: 'ignore',
    cwd: path.dirname(exe)
  })
  child.unref()
  let ms = null
  while (ms === null && Date.now() - started < 60_000) {
    const title = powershell([
      '-Command',
      `(Get-Process -Id ${child.pid} -ErrorAction SilentlyContinue).MainWindowTitle`
    ])
    if (title) ms = Date.now() - started
  }
  check('its window opens after a double-click', ms !== null, `${ms} ms`)
  await sleep(6000)
  desktopShot('first-open')
  return child.pid
}

/** With the launcher's own X. Playwright's close event waits for the game too, so look at the process. */
async function closeLauncher(app, page) {
  const { pid } = app.process()
  await page.locator('.lf-win--x').click()
  for (let i = 0; i < 30; i++) {
    if (!mainProcesses().some((p) => p.ProcessId === pid)) return
    await sleep(500)
  }
  throw new Error('the launcher is still running 15 s after its X')
}

async function openInstalled(exe, { simulate = true, args = scenario.args ?? [] } = {}) {
  const app = await electron.launch({
    executablePath: exe,
    args,
    env: { ...env, GALLIUM_DRIVER: 'llvmpipe', LIBGL_ALWAYS_SOFTWARE: '1' },
    cwd: path.dirname(exe),
    chromiumSandbox: true,
    timeout: 90_000
  })
  const page = await app.firstWindow()
  await page.locator('.lb-play').waitFor({ timeout: 60_000 })
  if (simulate)
    await app.evaluate(simulateInMainProcess, { pack: PACK, mesa: process.env.MESA_DIR })
  return { app, page }
}

/** Serialized into the main process of the installed app. */
function simulateInMainProcess(_electron, { pack, mesa }) {
  const load = process.mainModule.require.bind(process.mainModule)
  const nodeFs = load('fs')
  const nodePath = load('path')

  const account = {
    save: () => 'simulated-refresh-token',
    getMinecraft: async () => ({
      mclc: () => ({
        access_token: 'simulated',
        client_token: 'simulated',
        uuid: '00000000000000000000000000000000',
        name: 'ArfWindows',
        user_properties: '{}',
        meta: { type: 'msa' }
      })
    })
  }
  const { Auth } = load('msmc')
  Auth.prototype.launch = async () => account
  Auth.prototype.refresh = async () => account

  const axios = load('axios')
  ;(axios.default || axios).interceptors.request.use((config) => {
    if (String(config.url).endsWith('/packs.json')) {
      const packs = { production: pack, staging: pack, slot: pack }
      config.adapter = async () => ({
        data: JSON.stringify({ schema: 1, packs }),
        status: 200,
        statusText: 'OK',
        headers: {},
        config
      })
    }
    return config
  })

  const childProcess = load('child_process')
  const spawnReal = childProcess.spawn
  childProcess.spawn = function (command, ...rest) {
    if (mesa && /[\\/]javaw?\.exe$/i.test(command)) {
      for (const file of nodeFs.readdirSync(mesa)) {
        const target = nodePath.join(nodePath.dirname(command), file)
        if (!nodeFs.existsSync(target)) nodeFs.copyFileSync(nodePath.join(mesa, file), target)
      }
    }
    return spawnReal.call(this, command, ...rest)
  }
}

async function visitPages(page, suffix) {
  for (const [name, route] of [
    ['home', '/'],
    ['stages', '/stages'],
    ['shaders', '/shaders'],
    ['highlight', '/highlight'],
    ['notifications', '/notification'],
    ['profile', '/profile'],
    ['settings', '/settings']
  ]) {
    await page.evaluate((r) => (location.hash = r), route)
    await page.waitForTimeout(1500)
    await pageShot(page, `${name}${suffix}`)
  }
  await page.evaluate(() => (location.hash = '/'))
}

const lang = (page) =>
  page
    .locator('.lb-play')
    .innerText()
    .then((t) => t.trim())

/** Is the whole window, with Play and the close button, inside the usable part of the screen? */
async function checkWindowFits(app, page, label) {
  const view = await app.evaluate(({ BrowserWindow, screen }) => {
    const win = BrowserWindow.getAllWindows()[0]
    const display = screen.getDisplayMatching(win.getBounds())
    return { bounds: win.getBounds(), area: display.workArea, scale: display.scaleFactor }
  })
  const { bounds: b, area: a, scale } = view
  // Windows' own rounding at 125 % and 150 % leaves the window one unit larger.
  const inside = (left, top, width, height) =>
    left >= a.x - 2 &&
    top >= a.y - 2 &&
    left + width <= a.x + a.width + 2 &&
    top + height <= a.y + a.height + 2
  check(
    `the window fits the screen (${label})`,
    inside(b.x, b.y, b.width, b.height),
    `window ${b.width}x${b.height} at ${b.x},${b.y}, usable ${a.width}x${a.height}, scale ${scale}`
  )
  for (const [name, selector] of [
    ['Play', '.lb-play'],
    ['close', '.lf-win--x']
  ]) {
    const box = await page.locator(selector).boundingBox()
    const visible = box && inside(b.x + box.x, b.y + box.y, box.width, box.height)
    check(`${name} is on the screen (${label})`, visible, JSON.stringify(box))
  }
}

async function screenScenario() {
  await stage('installer wizard', installWithWizard)
  let exe = installedExe()
  if (!exe) {
    check('the wizard installs the app with Enter on each page', false)
    installSilently()
  }
  // The last page starts the launcher when its box stays ticked.
  await stage('close what the wizard started', async () => {
    await sleep(3000)
    note(`started by the wizard: ${mainProcesses().length}`)
    for (const p of mainProcesses()) process.kill(p.ProcessId)
    await sleep(2000)
  })
  exe = checkInstall()

  await stage('double-click', async () => {
    const pid = await startLikeAPlayer(exe)
    spawn(exe, scenario.args ?? [], { env, detached: true, stdio: 'ignore' }).unref()
    await sleep(8000)
    check(
      'a second double-click opens no second launcher',
      mainProcesses().length === 1,
      mainProcesses().length
    )
    desktopShot('second-open')
    for (const p of mainProcesses()) process.kill(p.ProcessId)
    note(`first pid ${pid}`)
    await sleep(2000)
  })

  await stage('Microsoft page', async () => {
    const { app, page } = await openInstalled(exe, { simulate: false })
    note(`Play button: ${await lang(page)}`)
    const popup = app.waitForEvent('window', { timeout: 60_000 })
    await page.locator('.lb-play').click()
    const microsoft = await popup
    await microsoft.waitForLoadState('domcontentloaded')
    await sleep(6000)
    check(
      'the Microsoft page opens',
      /login\.(live|microsoftonline)\.com/.test(microsoft.url()),
      new URL(microsoft.url()).host
    )
    desktopShot('microsoft-page')
    await microsoft.close()
    await pageShot(page, 'microsoft-closed')
    await visitPages(page, '')
    await closeLauncher(app, page)
  })

  // The launcher keeps the language of its first start: a French PC starts without that file.
  fs.rmSync(path.join(GAME, 'launcherOptions.json'), { force: true })
  for (const [label, steps, factor] of [
    ['100 %', 0, 1],
    ['125 %', 1, 1.25],
    ['150 %', 2, 1.5]
  ]) {
    await stage(`1366 x 768 at ${label}`, async () => {
      desktop('resolution', { X: 1366, Y: 768 })
      desktop('scale', { X: steps })
      await sleep(3000)
      const probe = await openInstalled(exe, { simulate: false, args: ['--lang=fr'] })
      const real = await probe.app.evaluate(({ screen }) => screen.getPrimaryDisplay().scaleFactor)
      let { app, page } = probe
      if (Math.abs(real - factor) > 0.01) {
        note(`Windows kept scale ${real}: forcing ${factor} in the app`)
        await closeLauncher(app, page)
        ;({ app, page } = await openInstalled(exe, {
          simulate: false,
          args: ['--lang=fr', `--force-device-scale-factor=${factor}`]
        }))
      }
      check(
        `the launcher is in French (${label})`,
        /jouer/i.test(await lang(page)),
        await lang(page)
      )
      await checkWindowFits(app, page, label)
      desktopShot(`scale-${factor}`)
      if (factor === 1.5) await visitPages(page, '-150')
      await app.close()
    })
  }
  desktop('scale', { X: 0 })

  await stage('update while the launcher is open', () => updateWhileOpen(exe))
  await stage('uninstall', async () => {
    const entry = uninstallEntry()
    powershell(
      [
        '-Command',
        `Start-Process cmd -ArgumentList '/c','"${entry.QuietUninstallString.replace(/'/g, "''")}"' -Wait`
      ],
      { timeout: 120_000 }
    )
    for (let i = 0; i < 20 && fs.existsSync(exe); i++) await sleep(1000)
    check('uninstall removes the app', !fs.existsSync(exe) && !uninstallEntry())
    check('uninstall keeps the player files', fs.existsSync(GAME), GAME)
  })
}

async function updateWhileOpen(exe) {
  const dir = process.env.UPDATE_DIR
  const server = http.createServer((req, res) => {
    // electron-builder names the file with spaces on disk and with hyphens in latest.yml.
    const wanted = path.basename(decodeURIComponent(req.url.split('?')[0]))
    const file = path.join(dir, wanted.endsWith('.exe') ? wanted.replace(/-/g, ' ') : wanted)
    if (!fs.existsSync(file)) return res.writeHead(404).end()
    res.writeHead(200, { 'Content-Length': fs.statSync(file).size })
    fs.createReadStream(file).pipe(res)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const before = uninstallEntry()?.DisplayVersion
  const { app, page } = await openInstalled(exe)
  const downloaded = await app.evaluate(async (_e, url) => {
    const { autoUpdater } = process.mainModule.require('electron-updater')
    autoUpdater.disableDifferentialDownload = true
    autoUpdater.setFeedURL({ provider: 'generic', url })
    const result = await autoUpdater.checkForUpdates()
    await result?.downloadPromise
    return result?.updateInfo?.version
  }, `http://127.0.0.1:${server.address().port}/`)
  check('the update downloads while the launcher is open', downloaded, downloaded)
  await pageShot(page, 'update-ready')
  await closeLauncher(app, page)
  let after = before
  for (let i = 0; i < 90 && after !== downloaded; i++) {
    await sleep(1000)
    after = uninstallEntry()?.DisplayVersion
  }
  check(
    'the update installs when the launcher closes',
    after === downloaded,
    `${before} -> ${after}`
  )
  server.close()
  await sleep(5000)
  const again = await openInstalled(exe)
  const version = await again.app.evaluate(({ app: a }) => a.getVersion())
  check('the updated launcher starts', version === downloaded, version)
  await again.app.close()
}

/** Clicks Play and follows the install until Java starts, with a picture at each new step. */
async function playUntilGameStarts(page) {
  const started = Date.now()
  await page.locator('.lb-play').click()
  let nextShot = 0
  while (Date.now() - started < INSTALL_MS) {
    if (gameProcesses().length > 0) {
      note(`Java started after ${Math.round((Date.now() - started) / 1000)} s`)
      return true
    }
    if (Date.now() > nextShot) {
      await pageShot(page, 'install')
      nextShot = Date.now() + 60_000
    }
    const failed = /LaunchMC error|not launching|Launch aborted/.exec(read(LAUNCHER_LOG))
    if (failed) {
      await pageShot(page, 'install-failed')
      const lines = read(LAUNCHER_LOG).split(/\r?\n/)
      throw new Error(
        lines
          .filter((l) => /error|warn/i.test(l))
          .slice(-12)
          .join('\n')
      )
    }
    await sleep(2000)
  }
  throw new Error('the install did not finish in time')
}

const FIRST_SCREEN = /seconds to start|Sound engine started|Error starting SoundSystem/

async function waitForFirstScreen() {
  const started = Date.now()
  let nextShot = 0
  while (Date.now() - started < GAME_MS) {
    const log = read(GAME_LOG)
    if (FIRST_SCREEN.test(log)) {
      await sleep(20_000)
      return Math.round((Date.now() - started) / 1000)
    }
    if (gameProcesses().length === 0) {
      throw new Error(`the game stopped before its first screen\n${log.slice(-3000)}`)
    }
    if (Date.now() > nextShot) {
      desktopShot('game-loading')
      nextShot = Date.now() + 25_000
    }
    await sleep(1000)
  }
  throw new Error(`no first screen in time\n${read(GAME_LOG).slice(-3000)}`)
}

async function gameScenario() {
  installSilently()
  const exe = checkInstall()
  await stage('first open', async () => {
    await startLikeAPlayer(exe)
    for (const p of mainProcesses()) process.kill(p.ProcessId)
    await sleep(2000)
  })
  let session = await openInstalled(exe)
  await stage('install and start the game', async () => {
    await pageShot(session.page, 'home')
    check('everything installs and Java starts', await playUntilGameStarts(session.page))
    const seconds = await waitForFirstScreen()
    check('the game reaches its first screen', true, `${seconds} s after Java`)
    desktopShot('game-first-screen')
    const log = read(GAME_LOG)
    note(`game language: ${/^lang:.*/m.exec(read(path.join(GAME, 'options.txt')))?.[0]}`)
    note(`renderer: ${/OpenGL.*|Backend API.*/.exec(log)?.[0]}`)
    // The accessibility question of a first start: Escape answers it and opens the title screen.
    desktop('keys', { Keys: '{ESC}' })
    await sleep(8000)
    desktopShot('game-title')
    check('the game is still running', gameProcesses().length === 1, gameProcesses().length)
  })
  if (gameProcesses().length === 0) return

  await stage('second launcher while the game runs', async () => {
    spawn(exe, scenario.args ?? [], { env, detached: true, stdio: 'ignore' }).unref()
    await sleep(8000)
    check(
      'no second launcher while the game runs',
      mainProcesses().length === 1,
      mainProcesses().length
    )
    desktopShot('second-launcher')
  })
  await stage('launcher closed while the game runs', async () => {
    await closeLauncher(session.app, session.page)
    for (const p of mainProcesses()) process.kill(p.ProcessId)
    await sleep(8000)
    check('the game survives when the launcher closes', gameProcesses().length === 1)
    session = await openInstalled(exe)
    await session.page.locator('.lb-play').click()
    await sleep(45_000)
    note(`games after Play in a reopened launcher: ${gameProcesses().length}`)
    await pageShot(session.page, 'play-while-game-runs')
    desktopShot('play-while-game-runs')
    const refused = read(LAUNCHER_LOG).includes('notifications.game_already_running')
    check('the reopened launcher says the game is already running', refused)
    check(
      'Play in a reopened launcher starts no second game',
      gameProcesses().length === 1,
      gameProcesses().length
    )
  })
  for (const p of gameProcesses()) process.kill(p.ProcessId)
  await session.app.close().catch(() => {})
}

function saveEvidence() {
  for (const [file, name] of [
    [LAUNCHER_LOG, 'launcher_log.txt'],
    [GAME_LOG, 'game-latest.log'],
    [path.join(GAME, 'options.txt'), 'options.txt']
  ]) {
    if (fs.existsSync(file)) fs.copyFileSync(file, path.join(OUT, name))
  }
  const crashes = path.join(GAME, 'crash-reports')
  if (fs.existsSync(crashes))
    fs.cpSync(crashes, path.join(OUT, 'crash-reports'), { recursive: true })
  let longest = ''
  if (fs.existsSync(DATA)) {
    for (const f of fs.readdirSync(DATA, { recursive: true })) {
      if (f.length > longest.length) longest = f
    }
    note(`longest path: ${DATA.length + 1 + longest.length} characters (${longest})`)
  }
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 2))
  const mark = (r) =>
    `| ${r.ok ? 'ok' : '**FAIL**'} | ${r.name} | ${r.detail.split('\n')[0].slice(0, 200).replace(/\|/g, '/')} |`
  const table = [
    `### ${SCENARIO}`,
    '| | Check | Detail |',
    '|---|---|---|',
    ...results.map(mark),
    ''
  ]
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${table.join('\n')}\n`)
  }
}

async function main() {
  desktopInBackground('watch', { Out: path.join(OUT, 'windows-seen.txt') })
  if (scenario.culture)
    powershell([
      '-Command',
      `Set-Culture ${scenario.culture}; Set-WinUserLanguageList ${scenario.culture} -Force`
    ])
  if (scenario.locks) {
    fs.mkdirSync(DATA, { recursive: true })
    desktopInBackground('lock', { Root: DATA, Out: path.join(OUT, 'locks.txt') })
  }
  try {
    await stage(SCENARIO, SCENARIO === 'screen' ? screenScenario : gameScenario)
  } finally {
    for (const p of [...gameProcesses(), ...mainProcesses()]) {
      try {
        process.kill(p.ProcessId)
      } catch (error) {
        note(`could not stop ${p.ProcessId}: ${error.message}`)
      }
    }
    fs.writeFileSync(stopFile, '')
    await stage('evidence', saveEvidence)
  }
  process.exit(results.every((r) => r.ok) ? 0 : 1)
}

main()
