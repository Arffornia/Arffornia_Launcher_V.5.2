// Game crash reports (Arffornia/docs#65): detect a crash when the game exits, collect the crash
// file and the end of latest.log, redact them, and send them to the website of the environment.
// No Electron or logger import: the launch flow and the unit tests drive it.
import fs from 'fs'
import path from 'path'

export const LOG_TAIL_LINES = 2000
// The website accepts 1 MB per text (Arffornia_Website CrashReportController).
export const MAX_TEXT_CHARS = 1_000_000
const REQUEST_TIMEOUT_MS = 20_000

/**
 * Names of the files in `<gameDir>/crash-reports` (empty when the folder does not exist).
 * @param {string} gameDir
 * @returns {string[]}
 */
export function listCrashReports(gameDir) {
  try {
    return fs
      .readdirSync(path.join(gameDir, 'crash-reports'))
      .filter((name) => name.endsWith('.txt'))
  } catch {
    return []
  }
}

/**
 * The newest crash report written since the launch, or null.
 * @param {string} gameDir
 * @param {string[]} before names listed right before the launch
 * @returns {string | null} absolute path
 */
export function findNewCrashReport(gameDir, before) {
  const known = new Set(before)
  const dir = path.join(gameDir, 'crash-reports')
  let newest = null
  for (const name of listCrashReports(gameDir)) {
    if (known.has(name)) continue
    const file = path.join(dir, name)
    const mtime = fs.statSync(file).mtimeMs
    if (!newest || mtime > newest.mtime) newest = { file, mtime }
  }
  return newest?.file ?? null
}

/**
 * A crash is a non-zero exit code or a new file in crash-reports/. A null code (killed by a
 * signal) alone is not a crash: the player or the system closed the game.
 * @param {{ exitCode: number | null | undefined, gameDir: string, before: string[] }} options
 * @returns {{ crashed: boolean, exitCode: number | null, crashReportPath: string | null }}
 */
export function detectCrash({ exitCode, gameDir, before }) {
  const crashReportPath = findNewCrashReport(gameDir, before)
  const code = typeof exitCode === 'number' ? exitCode : null
  return {
    crashed: (code !== null && code !== 0) || crashReportPath !== null,
    exitCode: code,
    crashReportPath
  }
}

/**
 * The last `count` lines of `text`.
 * @param {string} text
 * @param {number} [count]
 */
export function tailLines(text, count = LOG_TAIL_LINES) {
  const lines = text.split(/\r?\n/)
  if (lines.at(-1) === '') lines.pop()
  return lines.slice(-count).join('\n')
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Replace the user's home folder with `~`, in both slash styles (Windows logs mix them).
 * The home folder usually holds the account name of the computer.
 * @param {string} text
 * @param {string} home
 */
export function redactHomePath(text, home) {
  if (!home || home.length < 3) return text
  const variants = [...new Set([home, home.replace(/\\/g, '/'), home.replace(/\//g, '\\')])]
  const pattern = new RegExp(variants.map(escapeRegExp).join('|'), 'gi')
  return text.replace(pattern, '~')
}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

/**
 * Read and redact what is sent: the crash file (head kept) and the end of latest.log.
 * @param {{ gameDir: string, crashReportPath: string | null, redact: (text: string) => string, home: string }} options
 * @returns {{ crash_report: string | null, latest_log: string | null }}
 */
export function collectCrashFiles({ gameDir, crashReportPath, redact, home }) {
  const clean = (text) => redactHomePath(redact(text), home)
  const crash = crashReportPath ? readText(crashReportPath) : null
  const log = readText(path.join(gameDir, 'logs', 'latest.log'))
  return {
    crash_report: crash === null ? null : clean(crash).slice(0, MAX_TEXT_CHARS),
    latest_log: log === null ? null : clean(tailLines(log)).slice(-MAX_TEXT_CHARS)
  }
}

// Refresh a bit before the end: the exchange and the website check take a few seconds.
export const AUTH_REFRESH_MARGIN_MS = 10 * 60_000

/**
 * When the Minecraft access token of an MCLC authorization expires, in ms since the epoch.
 * msmc sets `meta.exp`; otherwise the JWT `exp` claim (seconds) is used.
 * @param {any} authorization result of msmc `token.mclc()`
 * @returns {number | null}
 */
export function authorizationExpiresAt(authorization) {
  if (typeof authorization?.meta?.exp === 'number') return authorization.meta.exp
  const payload = authorization?.access_token?.split('.')[1]
  if (!payload) return null
  try {
    const { exp } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    return typeof exp === 'number' ? exp * 1000 : null
  } catch {
    return null
  }
}

/**
 * True when the token is expired or expires within the margin. Unknown expiry: false.
 * @param {any} authorization
 * @param {number} [now]
 */
export function authorizationNeedsRefresh(authorization, now = Date.now()) {
  const expiresAt = authorizationExpiresAt(authorization)
  return expiresAt !== null && expiresAt - now < AUTH_REFRESH_MARGIN_MS
}

async function postJson(fetchImpl, url, body, token) {
  return fetchImpl(url, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  })
}

/**
 * Exchange the Minecraft access token for a website (Sanctum) token.
 * @param {string} apiBase e.g. 'https://staging.arffornia.com/api/'
 * @param {string} accessToken
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<string>}
 */
export async function fetchWebsiteToken(apiBase, accessToken, fetchImpl = fetch) {
  const response = await postJson(fetchImpl, new URL('auth/token/ms', apiBase).href, {
    access_token: accessToken
  })
  if (!response.ok) throw new Error(`token exchange failed with HTTP ${response.status}`)
  const { token } = await response.json()
  if (typeof token !== 'string' || token === '') throw new Error('token exchange returned no token')
  return token
}

/**
 * POST the report. Never throws: the result says whether the website accepted it.
 * @param {{ apiBase: string, getToken: () => Promise<string>, report: object, fetchImpl?: typeof fetch }} options
 * @returns {Promise<{ ok: boolean, status?: number, id?: number, error?: string }>}
 */
export async function sendCrashReport({ apiBase, getToken, report, fetchImpl = fetch }) {
  try {
    const token = await getToken()
    const response = await postJson(
      fetchImpl,
      new URL('crash-reports', apiBase).href,
      report,
      token
    )
    if (!response.ok) return { ok: false, status: response.status }
    const { id } = await response.json()
    return { ok: true, status: response.status, id }
  } catch (error) {
    return { ok: false, error: error?.message ?? String(error) }
  }
}
