import fs from 'fs'
import path from 'path'

const GB = 1024 ** 3
// Java, Minecraft and the pack once installed, by pack folder of Provisioning (measured 2026-12-24).
const INSTALLED_GB = { launcher: 2.1, 'demo-launcher': 1.3 }
// For the first start and the world.
const SPARE_GB = 0.9

/**
 * GB to have free for a whole install of `pack`; those of the biggest pack when it is not known.
 * @param {string | null} [pack]
 */
export function fullInstallGb(pack = null) {
  const installed = Object.hasOwn(INSTALLED_GB, pack)
    ? INSTALLED_GB[pack]
    : Math.max(...Object.values(INSTALLED_GB))
  return installed + SPARE_GB
}

const DISK_FULL = /\b(ENOSPC|EDQUOT)\b/
const WRITE_REFUSED = /\b(EACCES|EPERM|EROFS|EBUSY)\b/
// A Windows firewall refuses a connection with the same codes.
const CONNECTION_REFUSED = /\bconnect (EACCES|EPERM)\b/

function anyCauseMatches(error, codes) {
  for (let current = error, depth = 0; current && depth < 5; current = current.cause, depth++) {
    if (codes.test(typeof current === 'string' ? current : `${current.code} ${current.message}`))
      return true
  }
  return false
}

/**
 * True when `error` (an Error, its causes, or the message Nexus_Mods keeps) says the disk is full.
 * @param {unknown} error
 */
export function isDiskFull(error) {
  return anyCauseMatches(error, DISK_FULL)
}

/**
 * True when the system refused to write a file: rights, antivirus, or another program holding it.
 * @param {unknown} error see isDiskFull
 */
export function isWriteRefused(error) {
  return anyCauseMatches(error, WRITE_REFUSED) && !anyCauseMatches(error, CONNECTION_REFUSED)
}

/**
 * The notification that explains a failed write to the player.
 * @param {unknown} error see isDiskFull
 * @returns {string | null} null when `error` is about something else
 */
export function writeFailureMessageKey(error) {
  if (isDiskFull(error)) return 'notifications.disk_full'
  return isWriteRefused(error) ? 'notifications.folder_not_writable' : null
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
 * @param {{ statfs?: typeof fs.statfsSync, neededGb?: number }} [options] `neededGb` for the whole
 *   install, see fullInstallGb
 */
export function missingDiskGb(dirs, { statfs = fs.statfsSync, neededGb = fullInstallGb() } = {}) {
  let freeBytes
  try {
    const { bavail, bsize } = statfs(dirs[0])
    freeBytes = bavail * bsize
  } catch {
    return 0
  }
  const installedBytes = dirs.reduce((sum, dir) => sum + folderBytes(dir), 0)
  const missingBytes = neededGb * GB - installedBytes - freeBytes
  return missingBytes > 0 ? Math.ceil(missingBytes / GB) : 0
}
