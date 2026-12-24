import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  AUTH_REFRESH_MARGIN_MS,
  LOG_TAIL_LINES,
  authorizationExpiresAt,
  authorizationNeedsRefresh,
  collectCrashFiles,
  detectCrash,
  fetchWebsiteToken,
  listCrashReports,
  redactHomePath,
  saysJavaRefusedMemory,
  sendCrashReport,
  tailLines,
  wasStoppedForMemory
} from '../../src/main/crashReport'
import { REDACTED, createRedactor } from '../../src/main/redact'

const FIXTURES = path.resolve(__dirname, '../fixtures/crash')
const OLD_CRASH = 'crash-2026-11-29_20.00.00-client.txt'
const NEW_CRASH = 'crash-2026-11-30_21.04.11-client.txt'

let gameDir
beforeEach(() => {
  gameDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-crash-test-'))
})
afterEach(() => fs.rmSync(gameDir, { recursive: true, force: true }))

/** A game folder as it was at launch (old crash only), then the files the game wrote. */
function copyFixture(name, { before = [] } = {}) {
  fs.cpSync(path.join(FIXTURES, name), gameDir, { recursive: true })
  return before
}

describe('detectCrash', () => {
  it('reports a crash when the game wrote a new crash report, even with exit code 0', () => {
    // Arrange
    const before = copyFixture('game-with-crash', { before: [OLD_CRASH] })

    // Act
    const crash = detectCrash({ exitCode: 0, gameDir, before })

    // Assert
    expect(crash).toEqual({
      crashed: true,
      exitCode: 0,
      crashReportPath: path.join(gameDir, 'crash-reports', NEW_CRASH)
    })
  })

  it('reports a crash on a non-zero exit code without crash report', () => {
    // Arrange
    copyFixture('game-log-only')

    // Act
    const crash = detectCrash({ exitCode: 1, gameDir, before: [] })

    // Assert
    expect(crash).toEqual({ crashed: true, exitCode: 1, crashReportPath: null })
  })

  it('reports no crash on exit code 0 when every crash report is older than the launch', () => {
    // Arrange
    const before = copyFixture('game-with-crash', { before: [OLD_CRASH, NEW_CRASH] })

    // Act
    const crash = detectCrash({ exitCode: 0, gameDir, before })

    // Assert
    expect(crash.crashed).toBe(false)
  })

  it('reports no crash when the process was killed by a signal (null exit code)', () => {
    // Arrange
    copyFixture('game-log-only')

    // Act
    const crash = detectCrash({ exitCode: null, gameDir, before: [] })

    // Assert
    expect(crash).toEqual({ crashed: false, exitCode: null, crashReportPath: null })
  })

  it('picks the newest of several new crash reports', () => {
    // Arrange
    copyFixture('game-with-crash')
    const dir = path.join(gameDir, 'crash-reports')
    fs.utimesSync(path.join(dir, OLD_CRASH), new Date(1000), new Date(1000))

    // Act
    const crash = detectCrash({ exitCode: -1, gameDir, before: [] })

    // Assert
    expect(crash.crashReportPath).toBe(path.join(dir, NEW_CRASH))
  })

  it('lists no crash report when the game folder has none yet', () => {
    expect(listCrashReports(path.join(gameDir, 'missing'))).toEqual([])
  })
})

describe('wasStoppedForMemory', () => {
  const end = (over) => ({
    exitCode: 1,
    signal: null,
    javaRefusedMemory: false,
    hasCrashReport: false,
    ...over
  })

  it.each([0xc0000017, 0xc000012d, 0xc000012d | 0])(
    'recognises the Windows out of memory code %i',
    (exitCode) => {
      expect(wasStoppedForMemory(end({ exitCode }))).toBe(true)
    }
  )

  it('leaves other Windows crashes to the crash report', () => {
    expect(wasStoppedForMemory(end({ exitCode: 0xc0000005 }))).toBe(false)
  })

  it('leaves a game that wrote a crash report, then was killed, to the crash report', () => {
    expect(
      wasStoppedForMemory(end({ exitCode: null, signal: 'SIGKILL', hasCrashReport: true }))
    ).toBe(false)
  })
})

describe('saysJavaRefusedMemory', () => {
  it('ignores a full game heap, which needs more memory and not less', () => {
    expect(saysJavaRefusedMemory('java.lang.OutOfMemoryError: Java heap space')).toBe(false)
  })

  it('recognises a heap that does not fit at start', () => {
    expect(saysJavaRefusedMemory('Could not reserve enough space for 6291456KB object heap')).toBe(
      true
    )
  })
})

describe('collectCrashFiles', () => {
  const collect = (crashReportPath) =>
    collectCrashFiles({
      gameDir,
      crashReportPath,
      redact: createRedactor(['fixture-access-token-123456']),
      home: '/home/fixtureuser'
    })

  it('removes tokens, session JWTs and the home folder from the crash report', () => {
    // Arrange
    copyFixture('game-with-crash')

    // Act
    const { crash_report } = collect(path.join(gameDir, 'crash-reports', NEW_CRASH))

    // Assert
    expect(crash_report).toContain('java.lang.Throwable: Manually triggered debug crash')
    expect(crash_report).toContain('Game Directory: ~/.local/share/arffornia/game')
    expect(crash_report).toContain(`Session: ${REDACTED}`)
    expect(crash_report).not.toMatch(/eyJ|fixtureuser/)
  })

  it('removes the access token, the uuid and the home folder from the log', () => {
    // Arrange
    copyFixture('game-with-crash')

    // Act
    const { latest_log } = collect(null)

    // Assert
    expect(latest_log).toContain(`--accessToken ${REDACTED} --uuid ${REDACTED}`)
    expect(latest_log).toContain('and ~/.local/share/arffornia/game')
    expect(latest_log).not.toMatch(/fixture-access-token|0123456789abcdef|\/home\/fixtureuser/)
  })

  it('sends only the end of a long log', () => {
    // Arrange
    fs.mkdirSync(path.join(gameDir, 'logs'))
    const lines = Array.from({ length: LOG_TAIL_LINES + 500 }, (_, i) => `line ${i}`)
    fs.writeFileSync(path.join(gameDir, 'logs', 'latest.log'), lines.join('\n') + '\n')

    // Act
    const { latest_log } = collect(null)

    // Assert
    expect(latest_log.split('\n')).toEqual(lines.slice(-LOG_TAIL_LINES))
  })

  it('returns nulls when the game wrote neither file', () => {
    expect(collect(null)).toEqual({ crash_report: null, latest_log: null })
  })
})

describe('redactHomePath', () => {
  it('replaces a Windows home folder written with either slash, ignoring case', () => {
    const text = 'C:\\Users\\Fixture\\AppData and c:/users/fixture/AppData'

    expect(redactHomePath(text, 'C:\\Users\\Fixture')).toBe('~\\AppData and ~/AppData')
  })

  it('leaves the text alone when the home folder is unknown', () => {
    expect(redactHomePath('/home/a', '')).toBe('/home/a')
  })
})

describe('tailLines', () => {
  it('keeps the last lines and handles Windows line endings', () => {
    expect(tailLines('a\r\nb\r\nc\r\n', 2)).toBe('b\nc')
  })
})

describe('sending', () => {
  const API = 'https://staging.arffornia.com/api/'
  const jsonResponse = (status, body) => ({ ok: status < 300, status, json: async () => body })

  it('exchanges the Minecraft token for a website token', async () => {
    // Arrange
    const fetchImpl = vi.fn(async () => jsonResponse(200, { token: '1|website-token' }))

    // Act
    const token = await fetchWebsiteToken(API, 'mc-access-token', fetchImpl)

    // Assert
    expect(token).toBe('1|website-token')
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://staging.arffornia.com/api/auth/token/ms',
      expect.objectContaining({ method: 'POST', body: '{"access_token":"mc-access-token"}' })
    )
  })

  it('fails the exchange when the website refuses the Minecraft token', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(401, { message: 'no' }))

    await expect(fetchWebsiteToken(API, 'expired', fetchImpl)).rejects.toThrow('HTTP 401')
  })

  it('posts the report with the website token', async () => {
    // Arrange
    const fetchImpl = vi.fn(async () => jsonResponse(201, { id: 7 }))
    const report = { environment: 'staging', latest_log: 'log' }

    // Act
    const result = await sendCrashReport({
      apiBase: API,
      getToken: async () => '1|website-token',
      report,
      fetchImpl
    })

    // Assert
    expect(result).toEqual({ ok: true, status: 201, id: 7 })
    const [url, init] = fetchImpl.mock.calls[0]
    expect([url, init.headers.Authorization, JSON.parse(init.body)]).toEqual([
      'https://staging.arffornia.com/api/crash-reports',
      'Bearer 1|website-token',
      report
    ])
  })

  it('reports a refused report without throwing', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(429, {}))

    const result = await sendCrashReport({
      apiBase: API,
      getToken: async () => 't',
      report: {},
      fetchImpl
    })

    expect(result).toEqual({ ok: false, status: 429 })
  })

  it('reports a failed token exchange without throwing', async () => {
    const result = await sendCrashReport({
      apiBase: API,
      getToken: async () => {
        throw new Error('token exchange failed with HTTP 401')
      },
      report: {},
      fetchImpl: vi.fn()
    })

    expect(result).toEqual({ ok: false, error: 'token exchange failed with HTTP 401' })
  })
})

describe('Minecraft token expiry', () => {
  const jwtWithExp = (expSeconds) =>
    ['e30', Buffer.from(JSON.stringify({ exp: expSeconds })).toString('base64url'), 'sig'].join('.')
  const NOW = Date.UTC(2026, 10, 30, 12)

  it('reads the expiry msmc stores in meta.exp', () => {
    expect(authorizationExpiresAt({ access_token: 'x', meta: { exp: NOW } })).toBe(NOW)
  })

  it('reads the JWT exp claim when meta.exp is missing', () => {
    expect(authorizationExpiresAt({ access_token: jwtWithExp(NOW / 1000) })).toBe(NOW)
  })

  it('treats an expired token as needing a refresh', () => {
    expect(authorizationNeedsRefresh({ meta: { exp: NOW - 1 } }, NOW)).toBe(true)
  })

  it('treats a token expiring within the margin as needing a refresh', () => {
    const auth = { meta: { exp: NOW + AUTH_REFRESH_MARGIN_MS - 1 } }

    expect(authorizationNeedsRefresh(auth, NOW)).toBe(true)
  })

  it('keeps a token valid beyond the margin', () => {
    expect(authorizationNeedsRefresh({ meta: { exp: NOW + 3_600_000 } }, NOW)).toBe(false)
  })

  it('does not refresh when the expiry is unknown', () => {
    expect(authorizationNeedsRefresh({ access_token: 'opaque' }, NOW)).toBe(false)
  })
})
