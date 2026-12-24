import fs from 'fs'
import path from 'path'

const GB = 1024 ** 3
/** Java, Minecraft and the pack take about 2.1 GB (measured 2026-12-24); the rest is for the first start and the world. */
export const FULL_INSTALL_GB = 3

const DISK_FULL = /\b(ENOSPC|EDQUOT)\b/

/**
 * True when `error` (an Error, its causes, or the message Nexus_Mods keeps) says the disk is full.
 * @param {unknown} error
 */
export function isDiskFull(error) {
  for (let current = error, depth = 0; current && depth < 5; current = current.cause, depth++) {
    if (
      DISK_FULL.test(typeof current === 'string' ? current : `${current.code} ${current.message}`)
    )
      return true
  }
  return false
}

function folderBytes(dir) {
  let entries
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return 0
  }
  let total = 0
  for (const entry of entries) {
    const target = path.join(dir, entry.name)
    if (entry.isDirectory()) total += folderBytes(target)
    else if (entry.isFile()) total += fs.statSync(target, { throwIfNoEntry: false })?.size ?? 0
  }
  return total
}

/**
 * GB the player has to free before an install can finish, 0 when there is enough room (or when the
 * free space cannot be read: the download then reports a full disk itself).
 * @param {string[]} dirs folders of the install, already downloaded files count as done
 * @param {{ statfs?: typeof fs.statfsSync, fullInstallGb?: number }} [options]
 */
export function missingDiskGb(
  dirs,
  { statfs = fs.statfsSync, fullInstallGb = FULL_INSTALL_GB } = {}
) {
  let freeBytes
  try {
    const { bavail, bsize } = statfs(dirs[0])
    freeBytes = bavail * bsize
  } catch {
    return 0
  }
  const installedBytes = dirs.reduce((sum, dir) => sum + folderBytes(dir), 0)
  const missingBytes = fullInstallGb * GB - installedBytes - freeBytes
  return missingBytes > 0 ? Math.ceil(missingBytes / GB) : 0
}
