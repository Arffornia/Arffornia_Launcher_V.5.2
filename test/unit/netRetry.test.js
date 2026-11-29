import { describe, expect, it, vi } from 'vitest'
import {
  RETRY_DELAYS_MS,
  describeNetworkError,
  isTransientNetworkError,
  withNetRetry
} from '../../src/main/netRetry'

const URL = 'https://test.arffornia.com/pack/config/launcher/modList.json'

const enotfound = () =>
  Object.assign(new Error('getaddrinfo ENOTFOUND test.arffornia.com'), {
    code: 'ENOTFOUND',
    hostname: 'test.arffornia.com'
  })
const econnreset = () => Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })
const axiosTimeout = () =>
  Object.assign(new Error('timeout of 15000ms exceeded'), {
    code: 'ECONNABORTED',
    config: { url: URL }
  })
const http503 = () =>
  Object.assign(new Error('Request failed with status code 503'), {
    response: { status: 503 },
    config: { url: URL }
  })

const failures = [
  ['ENOTFOUND', enotfound, 'unreachable'],
  ['ECONNRESET', econnreset, 'unreachable'],
  ['a timeout', axiosTimeout, 'timeout'],
  ['HTTP 503', http503, 'server']
]

function flaky(failCount, makeError) {
  let calls = 0
  return vi.fn(async () => {
    calls++
    if (calls <= failCount) throw makeError()
    return 'ok'
  })
}

const noWait = async () => {}

describe('withNetRetry', () => {
  it.each(failures)('passes after 3 failures on %s', async (_name, makeError) => {
    // Arrange
    const fn = flaky(3, makeError)

    // Act
    const result = await withNetRetry(fn, { url: URL, sleep: noWait })

    // Assert
    expect(result).toBe('ok')
    expect(fn).toHaveBeenCalledTimes(4)
  })

  it.each(failures)('gives up after 4 tries on %s and names the host', async (_name, makeError) => {
    // Arrange
    const fn = flaky(99, makeError)

    // Act
    const error = await withNetRetry(fn, { url: URL, sleep: noWait }).catch((e) => e)

    // Assert
    expect(fn).toHaveBeenCalledTimes(4)
    expect(describeNetworkError(error).host).toBe('test.arffornia.com')
  })

  it('waits about 10 s in total between the 4 tries', async () => {
    // Arrange
    const waits = []

    // Act
    await withNetRetry(flaky(99, enotfound), {
      url: URL,
      sleep: async (ms) => waits.push(ms)
    }).catch(() => {})

    // Assert
    expect(waits).toEqual([...RETRY_DELAYS_MS])
    expect(waits.reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(10000)
    expect(waits.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(15000)
  })

  it('reports each retry with the try number and the host', async () => {
    // Arrange
    const onRetry = vi.fn()

    // Act
    await withNetRetry(flaky(2, enotfound), { url: URL, sleep: noWait, onRetry })

    // Assert
    expect(onRetry.mock.calls.map(([info]) => [info.attempt, info.max, info.host])).toEqual([
      [2, 4, 'test.arffornia.com'],
      [3, 4, 'test.arffornia.com']
    ])
  })

  it.each([
    ['HTTP 404', () => Object.assign(new Error('404'), { response: { status: 404 } })],
    ['a hash mismatch', () => new Error('Hash mismatch for https://x: expected sha1 a, got b')],
    ['invalid JSON', () => new SyntaxError('Unexpected token < in JSON at position 0')]
  ])('does not retry %s', async (_name, makeError) => {
    // Arrange
    const fn = flaky(99, makeError)

    // Act
    await withNetRetry(fn, { url: URL, sleep: noWait }).catch(() => {})

    // Assert
    expect(fn).toHaveBeenCalledTimes(1)
  })
})

describe('describeNetworkError', () => {
  it.each([
    [
      'a node-fetch DNS error (msmc)',
      { code: 'ENOTFOUND', message: 'request failed' },
      'unreachable'
    ],
    ['a msmc HTTP error object', { response: { status: 502 }, ts: 'error.auth.xsts' }, 'server'],
    [
      'an undici error with a cause',
      new TypeError('fetch failed', { cause: econnreset() }),
      'unreachable'
    ],
    [
      'a message-only error (Nexus_Java)',
      new Error('Error during API request: Error: getaddrinfo EAI_AGAIN api.azul.com'),
      'unreachable'
    ],
    ['a Nexus_Mods failure string', 'Request failed with status code 502', 'server'],
    ['HTTP 429', { response: { status: 429 } }, 'server'],
    ['HTTP 403', { response: { status: 403 } }, null]
  ])('classifies %s', (_name, error, kind) => {
    expect(describeNetworkError(error).kind).toBe(kind)
  })

  it('takes the host from the DNS error text when the error has no hostname field', () => {
    const error = new Error('Error during API request: Error: getaddrinfo EAI_AGAIN api.azul.com')

    expect(describeNetworkError(error).host).toBe('api.azul.com')
  })

  it('falls back to the requested URL for the host', () => {
    expect(describeNetworkError(econnreset(), URL).host).toBe('test.arffornia.com')
  })

  it('treats undefined and plain values as not transient', () => {
    expect(isTransientNetworkError(undefined)).toBe(false)
    expect(isTransientNetworkError(42)).toBe(false)
  })
})
