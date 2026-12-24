// Bounded retries for the network calls of the launch pipeline, and a player-facing description
// of the failure when the retries run out. Pure module: no Electron, no logger import.

// 4 tries, about 10 s of waiting: long enough for a DNS or Wi-Fi blip, short enough that a real
// outage still ends in a clear message quickly.
export const RETRY_DELAYS_MS = Object.freeze([1000, 3000, 6000])

const UNREACHABLE_CODES = new Set([
  'ENOTFOUND',
  'EAI_AGAIN',
  'ECONNRESET',
  'ECONNREFUSED',
  'ENETUNREACH',
  'ENETDOWN',
  'EHOSTUNREACH',
  'EHOSTDOWN',
  'EPIPE',
  'ERR_NETWORK',
  'UND_ERR_SOCKET',
  'UND_ERR_CONNECT_TIMEOUT'
])
const TIMEOUT_CODES = new Set([
  'ETIMEDOUT',
  'ESOCKETTIMEDOUT',
  'ECONNABORTED',
  'ERR_SOCKET_CONNECTION_TIMEOUT'
])

// Some libraries (Nexus_Java, Nexus_Mods failure records) keep only the message of the original
// error, so the code is also looked for in the text.
const CODE_IN_TEXT =
  /\b(ENOTFOUND|EAI_AGAIN|ECONNRESET|ECONNREFUSED|ENETUNREACH|ENETDOWN|EHOSTUNREACH|EHOSTDOWN|EPIPE|ETIMEDOUT|ECONNABORTED)\b/
const HOST_IN_TEXT = /\b(?:ENOTFOUND|EAI_AGAIN)\s+([A-Za-z0-9.-]+)/
const STATUS_IN_TEXT = /status code (\d{3})\b/
const TIMEOUT_IN_TEXT = /\btimeout of \d+ms exceeded\b|\bsocket hang up\b|\bnetwork timeout\b/i

/** The `kind` of each failure and the notification key that explains it to the player. */
export const FAILURE_MESSAGE_KEYS = Object.freeze({
  unreachable: 'notifications.network_unreachable',
  timeout: 'notifications.network_timeout',
  server: 'notifications.network_server_error'
})

function errorChain(error) {
  const chain = []
  let current = error
  while (current && typeof current === 'object' && chain.length < 5) {
    chain.push(current)
    current = current.cause
  }
  return chain
}

function statusOf(err) {
  const status = err.response?.status ?? err.status
  return typeof status === 'number' ? status : null
}

function hostOf(url) {
  try {
    return new URL(url).hostname || null
  } catch {
    return null
  }
}

function kindOf(err) {
  const status = statusOf(err)
  if (status !== null) {
    return status >= 500 || status === 429 || status === 408 ? 'server' : null
  }
  if (typeof err.code === 'string') {
    if (UNREACHABLE_CODES.has(err.code)) return 'unreachable'
    if (TIMEOUT_CODES.has(err.code)) return 'timeout'
  }
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return 'timeout'
  const text = typeof err.message === 'string' ? err.message : ''
  const code = CODE_IN_TEXT.exec(text)?.[1]
  if (code) return TIMEOUT_CODES.has(code) ? 'timeout' : 'unreachable'
  if (TIMEOUT_IN_TEXT.test(text)) return 'timeout'
  const textStatus = Number(STATUS_IN_TEXT.exec(text)?.[1])
  if (textStatus >= 500 || textStatus === 429 || textStatus === 408) return 'server'
  return null
}

/**
 * What kind of transient network failure `error` is, and which host it concerns.
 * `kind` is null for anything that is not worth retrying (404, hash mismatch, bad JSON...).
 * @param {unknown} error an Error, an axios/node-fetch error, a msmc `{ response }` object or a string
 * @param {string} [url] the URL that was requested, used when the error does not name the host
 * @returns {{ kind: 'unreachable' | 'timeout' | 'server' | null, host: string | null }}
 */
export function describeNetworkError(error, url) {
  const chain = errorChain(typeof error === 'string' ? { message: error } : error)
  let kind = null
  let host = null
  for (const err of chain) {
    kind ??= kindOf(err)
    host ??=
      (typeof err.hostname === 'string' && err.hostname) ||
      HOST_IN_TEXT.exec(typeof err.message === 'string' ? err.message : '')?.[1] ||
      hostOf(err.config?.url) ||
      hostOf(err.response?.url) ||
      hostOf(err.url) ||
      null
  }
  return { kind, host: host ?? hostOf(url) ?? hostOf(error?.requestUrl) }
}

export function isTransientNetworkError(error) {
  return describeNetworkError(error).kind !== null
}

const realSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Run `fn`, retrying transient network failures after each delay of `delaysMs`.
 * The error of the last try is rethrown with `requestUrl` set, so the final message can name the
 * host even when the error itself does not.
 * @template T
 * @param {() => Promise<T>} fn called again from scratch on each try
 * @param {object} [options]
 * @param {string} [options.url] what is fetched, for logs and the failure message
 * @param {readonly number[]} [options.delaysMs]
 * @param {(info: { attempt: number, max: number, host: string | null, kind: string, delayMs: number }) => void} [options.onRetry]
 * @param {{ warn: (message: string) => void }} [options.logger]
 * @param {(ms: number) => Promise<void>} [options.sleep]
 * @returns {Promise<T>}
 */
export async function withNetRetry(fn, options = {}) {
  const { url, delaysMs = RETRY_DELAYS_MS, onRetry, logger, sleep = realSleep } = options
  const max = delaysMs.length + 1
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn()
    } catch (error) {
      const { kind, host } = describeNetworkError(error, url)
      if (kind === null || attempt >= max) {
        if (url && error && typeof error === 'object' && !error.requestUrl) {
          try {
            error.requestUrl = url
          } catch {
            // frozen error object: the host is then only known from the error itself
          }
        }
        throw error
      }
      const delayMs = delaysMs[attempt - 1]
      logger?.warn(
        `Network ${kind} on ${host ?? url ?? 'request'} (try ${attempt}/${max}), ` +
          `retrying in ${delayMs} ms`
      )
      onRetry?.({ attempt: attempt + 1, max, host, kind, delayMs })
      await sleep(delayMs)
    }
  }
}
