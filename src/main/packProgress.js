import fs from 'fs'
import path from 'path'

// Progress of a pack sync: which mod it is at, under the name players know, and how much of the
// pack is done by size, so that one 90 MB mod does not weigh as much as a 2 KB setting.

const POLL_MS = 250
// Only files that take a while to download are worth watching.
const WATCHED_BYTES = 1024 * 1024
// The index of the pack's settings gives no size; they are small text files.
const SETTING_BYTES = 4 * 1024
const DEFAULT_MOD_BYTES = 1024 * 1024

export const isMod = (filePath) => /^mods[\\/]/.test(filePath)

const isSize = (size) => Number.isFinite(size) && size > 0

/** Files where Nexus_Mods writes `file` while it downloads: `<file>.<random>.part`. */
function partsOf(file) {
  const prefix = `${path.basename(file)}.`
  try {
    return fs
      .readdirSync(path.dirname(file))
      .filter((name) => name.startsWith(prefix) && name.endsWith('.part'))
      .map((name) => path.join(path.dirname(file), name))
  } catch {
    return []
  }
}

/** Bytes of the newest part that is not in `leftovers`, the parts of downloads that were cut short. */
function downloadedBytes(file, leftovers) {
  try {
    const parts = partsOf(file)
      .filter((part) => !leftovers.includes(part))
      .map((part) => fs.statSync(part))
      .sort((a, b) => b.mtimeMs - a.mtimeMs)
    return parts[0]?.size ?? 0
  } catch {
    // Renamed since the listing, or held by an antivirus: the next look will tell.
    return 0
  }
}

/**
 * @param {object} options
 * @param {string} options.gameDir
 * @param {{ onStep?: Function, onProgress?: Function }} [options.callback]
 * @param {Array<{ getFilePath: () => string }>} options.files filled by the caller before the sync
 * @param {Map<string, { name?: string, size?: number }>} options.details by file path
 */
export function createPackProgress({ gameDir, callback, files, details }) {
  let sizes = null
  let total = 0
  let before = 0
  let current = null

  function measure() {
    const known = files
      .filter((f) => isMod(f.getFilePath()))
      .map((f) => details.get(f.getFilePath())?.size)
      .filter(isSize)
    const typicalMod = known.length
      ? known.reduce((sum, size) => sum + size, 0) / known.length
      : DEFAULT_MOD_BYTES
    sizes = files.map((f) => {
      const { size } = details.get(f.getFilePath()) ?? {}
      if (isSize(size)) return size
      return isMod(f.getFilePath()) ? typicalMod : SETTING_BYTES
    })
    total = sizes.reduce((sum, size) => sum + size, 0)
  }

  const emit = (bytes) =>
    callback?.onProgress?.((before + bytes) / total, current.fileName, current.place)

  return {
    nexusCallback: {
      onStep: (step) => callback?.onStep?.(step),
      onProgress(done, _count, fileName) {
        if (sizes?.length !== files.length) measure()
        const at = done - 1
        const filePath = files[at].getFilePath()
        const mod = isMod(filePath)
        const countSameKind = (list) => list.filter((f) => isMod(f.getFilePath()) === mod).length
        before = sizes.slice(0, at).reduce((sum, size) => sum + size, 0)
        current = {
          fileName,
          place: {
            kind: mod ? 'mods' : 'files',
            displayName: details.get(filePath)?.name ?? null,
            index: countSameKind(files.slice(0, done)),
            total: countSameKind(files)
          }
        }
        emit(0)
      }
    },
    /** Reports the bytes of a large file as they arrive. */
    watch(modFile) {
      const sync = modFile.sync.bind(modFile)
      modFile.sync = async (...args) => {
        const size = details.get(modFile.getFilePath())?.size
        if (!isSize(size) || size < WATCHED_BYTES) return sync(...args)
        const file = path.join(gameDir, modFile.getFilePath())
        const leftovers = partsOf(file)
        const timer = setInterval(() => {
          const bytes = Math.min(downloadedBytes(file, leftovers), size)
          if (bytes > 0) emit(bytes)
        }, POLL_MS)
        try {
          return await sync(...args)
        } finally {
          clearInterval(timer)
        }
      }
    }
  }
}
