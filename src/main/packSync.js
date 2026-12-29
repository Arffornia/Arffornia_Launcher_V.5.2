import axios from 'axios'
import fs from 'fs'
import path from 'path'
import { NexusMods, ModFile, getHashTypeFromStr } from '@arffornia/nexus_mods'
import { lockUrlFor, splitModList } from './modLock'
import { isDiskFull } from './diskSpace'
import { RETRY_DELAYS_MS, describeNetworkError, withNetRetry } from './netRetry'
import { choosePack, packUrls } from './packChoice'
import { createPackProgress, isMod } from './packProgress'

// Pack sync for a launch: fetch the mod list, its lock and the external files index (each with
// bounded retries), then download and verify every file with Nexus_Mods.
//
// Verified pack cache: after a sync with zero failures, the resolved file list (path, hash, URL)
// is saved in the game folder. When the mod list cannot be fetched because of a network failure,
// that list is used instead, but only to check the files already on disk:
//   - it was written only after every file was downloaded and matched its hash, so it describes
//     a state that was complete and launchable;
//   - it is per game folder, which is per environment, and is ignored when it was saved for
//     another pack (or, when even the pack choice is unreachable, for another environment);
//   - every mod (`mods/`) must still be present and match its hash. A missing or changed mod would
//     need a download, which fails offline, so the launch stops with the network message instead;
//   - other files (configs, servers.dat) only need to exist: the game and the launcher rewrite
//     them after every sync, so their hash never matches the list, and the online sync would
//     overwrite them anyway; a missing one still stops the launch;
//   - nothing is deleted from the mods folder in this mode.
// What it cannot know is whether the pack changed online since: the player is warned, and the
// server refuses a client whose mods differ, so the worst case is a refused join, not a broken
// install. It is used when any of the documents (pack choice, mod list, lock, index) stays
// unreachable, since the pack cannot be synced without all of them. It is never used when they
// were fetched but some files failed to download: then the files on disk are known to be stale.
// Jars in mods/ that are not in the list are left in place (no deletion offline); the server
// refuses a client whose mods differ.

export const PACK_CACHE_FILE = path.join('.arffornia', 'verified-pack.json')
const PACK_CACHE_SCHEMA = 1
const JSON_TIMEOUT_MS = 10000
// Error codes Nexus_Mods 1.1.0 does not retry itself (its RETRYABLE_CODES leave them out).
const NOT_RETRIED_BY_NEXUS = /\b(ENOTFOUND|ENETDOWN|EHOSTDOWN)\b/
const HASH_LENGTH = { SHA1: 40, MD5: 32, SHA256: 64 }

// Leaves out what the system or an interrupted download puts there (.DS_Store, *.part).
const MOD_FILE_NAME = /\.jar(\.disabled)?$/i

async function fetchJsonText(url) {
  const response = await axios.get(url, {
    timeout: JSON_TIMEOUT_MS,
    responseType: 'text',
    transformResponse: (d) => d
  })
  JSON.parse(response.data)
  return response.data
}

function externalIndexUrl(baseUrl) {
  return new URL('index.json', baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`).href
}

function isCacheEntry(entry) {
  if (!entry || typeof entry !== 'object') return false
  const { path: p, hash, hashType, url } = entry
  return (
    typeof p === 'string' &&
    p !== '' &&
    !path.isAbsolute(p) &&
    !p.split(/[\\/]/).includes('..') &&
    Object.hasOwn(HASH_LENGTH, hashType) &&
    typeof hash === 'string' &&
    new RegExp(`^[0-9a-fA-F]{${HASH_LENGTH[hashType]}}$`).test(hash) &&
    typeof url === 'string' &&
    url.startsWith('https://')
  )
}

/**
 * @param {string} gameDir
 * @param {(modListUrl: string) => boolean} isWantedPack
 * @returns {Array<{path: string, hash: string, hashType: string, url: string}> | null}
 */
export function readPackCache(gameDir, isWantedPack, fsImpl = fs) {
  try {
    const cache = JSON.parse(fsImpl.readFileSync(path.join(gameDir, PACK_CACHE_FILE), 'utf8'))
    if (cache?.schema !== PACK_CACHE_SCHEMA || typeof cache.modListUrl !== 'string') return null
    if (!isWantedPack(cache.modListUrl)) return null
    if (!Array.isArray(cache.files) || cache.files.length === 0) return null
    return cache.files.every(isCacheEntry) ? cache.files : null
  } catch {
    return null
  }
}

export function writePackCache(
  gameDir,
  modListUrl,
  modFiles,
  { details = new Map(), fsImpl = fs } = {}
) {
  const files = modFiles.map((f) => ({
    path: f.getFilePath(),
    hash: f.getHash(),
    hashType: String(f.gethashType()),
    url: f.getUrl(),
    ...details.get(f.getFilePath())
  }))
  if (!files.every(isCacheEntry)) return false
  const file = path.join(gameDir, PACK_CACHE_FILE)
  const tmp = `${file}.tmp`
  fsImpl.mkdirSync(path.dirname(file), { recursive: true })
  fsImpl.writeFileSync(
    tmp,
    JSON.stringify({
      schema: PACK_CACHE_SCHEMA,
      modListUrl,
      savedAt: new Date().toISOString(),
      files
    })
  )
  fsImpl.renameSync(tmp, file)
  return true
}

// Nexus_Mods goes through every file one by one and retries each: with the connection gone, the 700
// files of the pack would take half an hour to fail. After this many files in a row, the others fail
// at once with the same error. A full disk stops at the first file.
const MAX_NETWORK_FAILURES_IN_A_ROW = 2

function stopWhenHopeless() {
  let failuresInARow = 0
  let fatalError = null
  return (modFile) => {
    const sync = modFile.sync.bind(modFile)
    modFile.sync = async (...args) => {
      if (fatalError) throw fatalError
      try {
        const status = await sync(...args)
        if (status === 'downloaded') failuresInARow = 0
        return status
      } catch (error) {
        const { kind } = describeNetworkError(error)
        failuresInARow = kind ? failuresInARow + 1 : 0
        // A file that timed out already took 4 tries of 30 s.
        if (
          isDiskFull(error) ||
          kind === 'timeout' ||
          failuresInARow >= MAX_NETWORK_FAILURES_IN_A_ROW
        ) {
          fatalError = error
        }
        throw error
      }
    }
  }
}

// Nexus_Mods keeps its registered files private; this records them through the public method.
function recordingNexusMods(gameDir, callback, details) {
  const registered = []
  const progress = createPackProgress({ gameDir, callback, files: registered, details })
  const nexusMods = new NexusMods(gameDir, progress.nexusCallback)
  const guard = stopWhenHopeless()
  const add = nexusMods.addModFile.bind(nexusMods)
  nexusMods.addModFile = (modFile) => {
    progress.watch(modFile)
    guard(modFile)
    registered.push(modFile)
    add(modFile)
  }
  return { nexusMods, registered }
}

/**
 * The pack this environment would install, asked once.
 * @param {{ configUrl: string, environmentId: string }} options
 * @returns {Promise<string | null>} null when it cannot be read: syncPack then reports the problem
 */
export async function peekPack({ configUrl, environmentId }) {
  const retry = (url) => ({ url, delaysMs: [] })
  return choosePack({ configUrl, environmentId, fetchText: fetchJsonText, retry }).catch(() => null)
}

async function fetchPackDocuments({ modListUrl, externalFilesUrl, retry }) {
  const modList = JSON.parse(await withNetRetry(() => fetchJsonText(modListUrl), retry(modListUrl)))

  const lockUrl = lockUrlFor(modListUrl)
  let lock = null
  try {
    lock = JSON.parse(await withNetRetry(() => fetchJsonText(lockUrl), retry(lockUrl)))
  } catch (error) {
    // A lock that is missing (404) or invalid only makes the launch slower; one that cannot be
    // reached means the network is down, and every live lookup would fail as well.
    if (describeNetworkError(error).kind !== null) throw error
    retry(lockUrl).logger?.warn(
      `No usable mod lock (${error?.message ?? error}); resolving every mod online.`
    )
  }

  const indexUrl = externalIndexUrl(externalFilesUrl)
  const externalIndex = await withNetRetry(() => fetchJsonText(indexUrl), retry(indexUrl))
  return { modList, lock, externalIndex }
}

function isSamePack(files, { modList, lock, externalIndex }) {
  const { locked, remaining } = splitModList(modList, lock)
  const known = [...locked, ...(JSON.parse(externalIndex).files ?? [])]
  // Mods outside the lock are only resolved by the sync itself: they can be counted, not compared.
  const unresolved = ['curseforge', 'modrinth', 'github-releases'].reduce(
    (sum, source) => sum + (remaining.mods[source]?.length ?? 0),
    0
  )
  if (files.length !== known.length + unresolved) return false
  const hashes = new Map(files.map((f) => [f.path, f.hash.toLowerCase()]))
  return known.every((f) => hashes.get(f.path) === String(f.hash).toLowerCase())
}

/**
 * Whether the pack on the disk is the published one, without downloading or hashing any file.
 * @param {{ gameDir: string, configUrl: string, environmentId: string, logger: { warn: Function } }} options
 * @returns {Promise<'ready' | 'update' | 'missing'>} `ready` too when the published pack cannot be
 *   read: a launch then starts from the last verified pack
 */
export async function readPackState({ gameDir, configUrl, environmentId, logger }) {
  const files = readPackCache(gameDir, (url) => url.startsWith(configUrl))
  if (!files?.every((f) => fs.existsSync(path.join(gameDir, f.path)))) return 'missing'
  const retry = (url) => ({ url, delaysMs: [], logger })
  try {
    const pack = await choosePack({ configUrl, environmentId, fetchText: fetchJsonText, retry })
    const urls = packUrls(configUrl, pack)
    if (!readPackCache(gameDir, (url) => url === urls.modListUrl)) return 'update'
    return isSamePack(files, await fetchPackDocuments({ ...urls, retry })) ? 'ready' : 'update'
  } catch (error) {
    logger.warn(`Could not look for a pack update: ${error.message}`)
    return 'ready'
  }
}

// A mod that only the live lookup resolves has no known file name before it: it stays unnamed.
function modDetails(locked, remaining) {
  const releases = remaining.mods['github-releases'] ?? []
  return new Map([
    ...locked.map((entry) => [entry.path, { name: entry.displayName, size: entry.size }]),
    ...releases.map((mod) => [`mods/${mod.assetName}`, { name: mod.displayName }])
  ])
}

async function syncOnline({
  gameDir,
  modListUrl,
  externalFilesUrl,
  callback,
  logger,
  docs,
  onPlayerModsRemoved
}) {
  const { locked, remaining } = splitModList(docs.modList, docs.lock)
  const details = modDetails(locked, remaining)
  const { nexusMods, registered } = recordingNexusMods(gameDir, callback, details)
  for (const entry of locked) {
    nexusMods.addModFile(
      new ModFile(entry.path, entry.hash, getHashTypeFromStr(entry.hashType), entry.url)
    )
  }
  const live =
    remaining.mods.curseforge.length +
    remaining.mods.modrinth.length +
    (remaining.mods['github-releases']?.length ?? 0)
  logger.info(`Mod list: ${locked.length} from the lock, ${live} resolved online.`)

  await nexusMods.loadModsFromJson(JSON.stringify(remaining))
  await nexusMods.loadExternalFiles(
    externalFilesUrl.endsWith('/') ? externalFilesUrl : `${externalFilesUrl}/`,
    docs.externalIndex
  )

  const result = await nexusMods.updateMods(true, true)
  // Nexus_Mods >= 1.1.0 returns { failures: [...] }; older versions return nothing.
  const failures = Array.isArray(result?.failures) ? result.failures : []
  const previousFiles = readPackCache(gameDir, () => true) ?? []
  // Nexus_Mods deletes them even when other files failed, so this cannot wait for a full sync.
  const playerMods = playerModsAmong(result?.deleted ?? [], previousFiles)
  if (playerMods.length > 0) {
    logger.info(`Removed mods that are not in the pack: ${playerMods.join(', ')}`)
    onPlayerModsRemoved?.(playerMods)
  }
  if (failures.length === 0) {
    removeStalePackFiles(gameDir, previousFiles, registered, logger)
    try {
      if (!writePackCache(gameDir, modListUrl, registered, { details })) {
        logger.warn('Verified pack not saved: some files have no usable hash; no offline fallback.')
      }
    } catch (error) {
      logger.warn(`Could not save the verified pack list: ${error.message}`)
    }
  }
  return failures
}

// A mod of the last verified pack was dropped by a pack update: that is not the player's doing.
function playerModsAmong(deletedNames, previousFiles) {
  const fromPack = new Set(previousFiles.filter((f) => isMod(f.path)).map((f) => f.path.slice(5)))
  return deletedNames.filter((name) => MOD_FILE_NAME.test(name) && !fromPack.has(name))
}

// Nexus_Mods only cleans mods/. Files of the previous sync that this pack does not have (another
// pack, or an upgrade that dropped them) would stay: a KubeJS script about an absent mod is an
// error screen at the next start.
function removeStalePackFiles(gameDir, previousFiles, registered, logger) {
  const kept = new Set(registered.map((f) => path.normalize(f.getFilePath())))
  for (const file of previousFiles) {
    if (isMod(file.path) || kept.has(path.normalize(file.path))) continue
    try {
      fs.rmSync(path.join(gameDir, file.path), { force: true })
      logger.info(`Removed ${file.path}: it is not in the pack any more.`)
    } catch (error) {
      logger.warn(`Could not remove the old pack file ${file.path}: ${error.message}`)
    }
  }
}

async function syncFromCache({ gameDir, callback, files }) {
  const checked = files
    .filter((f) => isMod(f.path) || !fs.existsSync(path.join(gameDir, f.path)))
    .map((f) => new ModFile(f.path, f.hash, getHashTypeFromStr(f.hashType), f.url))
  const progress = createPackProgress({
    gameDir,
    callback,
    files: checked,
    details: new Map(files.map((f) => [f.path, f]))
  })
  const nexusMods = new NexusMods(gameDir, progress.nexusCallback)
  for (const f of checked) nexusMods.addModFile(f)
  const result = await nexusMods.updateMods(true, false)
  return Array.isArray(result?.failures) ? result.failures : []
}

/**
 * @param {object} options
 * @param {string} options.gameDir
 * @param {string} options.configUrl the environment's `config/` folder (src/main/packChoice.js)
 * @param {string} options.environmentId
 * @param {object} [options.callback] Nexus_Mods progress callback
 * @param {{ info: Function, warn: Function, error: Function }} options.logger
 * @param {Function} [options.onRetry] see withNetRetry
 * @param {() => void} [options.onFetched] called once the documents are fetched (or the cache is used)
 * @param {(fileNames: string[]) => void} [options.onPlayerModsRemoved] called with the mods the
 *   player had added by hand, once they are deleted
 * @param {readonly number[]} [options.delaysMs]
 * @param {(ms: number) => Promise<void>} [options.sleep]
 * @returns {Promise<{ source: 'online' | 'cache', failures: Array<{stage: string, name: string, error: string}>, network: { kind: string, host: string | null } | null }>}
 *   `network` is set when every failure is a network one, and for the cache fallback
 * @throws the network error of the document fetch when it failed and no verified cache matches
 */
export async function syncPack(options) {
  const {
    gameDir,
    configUrl,
    environmentId,
    callback,
    logger,
    onRetry,
    onFetched,
    onPlayerModsRemoved,
    delaysMs = RETRY_DELAYS_MS,
    sleep
  } = options
  const retry = (url) => ({ url, delaysMs, onRetry, logger, sleep })

  let docs
  let urls = null
  try {
    const pack = await choosePack({ configUrl, environmentId, fetchText: fetchJsonText, retry })
    logger.info(`Pack of ${environmentId}: ${pack}.`)
    urls = packUrls(configUrl, pack)
    docs = await fetchPackDocuments({ ...urls, retry })
  } catch (error) {
    const { kind, host } = describeNetworkError(error, error?.requestUrl ?? configUrl)
    const isWantedPack = (url) => (urls ? url === urls.modListUrl : url.startsWith(configUrl))
    const files = kind !== null ? readPackCache(gameDir, isWantedPack) : null
    if (!files) throw error
    logger.warn(
      `Pack list unreachable (${kind} on ${host}); checking the ${files.length} files of the ` +
        'last verified pack instead.'
    )
    onFetched?.()
    const failures = await syncFromCache({ gameDir, callback, files })
    if (failures.length > 0) {
      logger.error(
        `The last verified pack does not match the installed files (${failures.length} ` +
          'file(s) would need a download); not launching offline.'
      )
      throw error
    }
    return { source: 'cache', failures: [], network: { kind, host } }
  }
  onFetched?.()

  // Nexus_Mods already retries timeouts, resets and 5xx (3 retries each), but not DNS or
  // network-down errors. Only those are retried here, as a whole: files already synced are only
  // re-hashed. Anything else (hash mismatch, 404, a timeout Nexus gave up on) is returned at once.
  const max = delaysMs.length + 1
  for (let attempt = 1; ; attempt++) {
    const failures = await syncOnline({
      gameDir,
      ...urls,
      callback,
      logger,
      docs,
      onPlayerModsRemoved
    })
    if (failures.length === 0) return { source: 'online', failures, network: null }
    const network = failures.map((f) => describeNetworkError(f.error))
    const allNetwork = network.every((n) => n.kind !== null)
    const nexusSkipped = failures.some((f) => NOT_RETRIED_BY_NEXUS.test(String(f.error)))
    if (attempt >= max || !allNetwork || !nexusSkipped) {
      return {
        source: 'online',
        failures,
        network: allNetwork
          ? { kind: network[0].kind, host: network.find((n) => n.host)?.host ?? null }
          : null
      }
    }
    const delayMs = delaysMs[attempt - 1]
    logger.warn(
      `${failures.length} pack file(s) failed on a network error (try ${attempt}/${max}), ` +
        `retrying in ${delayMs} ms`
    )
    onRetry?.({
      attempt: attempt + 1,
      max,
      host: network.find((n) => n.host)?.host ?? null,
      kind: network[0].kind,
      delayMs
    })
    await (sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))))(delayMs)
  }
}
