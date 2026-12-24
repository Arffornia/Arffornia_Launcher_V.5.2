import fs from 'fs'

// On Windows an antivirus or the search indexer opens each new file for a moment, and renaming a
// file (or a folder holding one) that someone else has open fails at once. The game libraries
// (Nexus_Java, Nexus_Mods) and the launcher all finish a download with a rename, so the retry sits
// on fs itself, like graceful-fs does.
const LOCKED = new Set(['EPERM', 'EACCES', 'EBUSY'])
const RETRY_DELAY_MS = 100
export const LOCK_TIMEOUT_MS = 15_000

const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Makes renameSync and promises.rename of `fsImpl` wait for a file held by another program. */
export function retryLockedRenames(
  fsImpl = fs,
  { platform = process.platform, timeoutMs = LOCK_TIMEOUT_MS } = {}
) {
  if (platform !== 'win32') return
  const renameSync = fsImpl.renameSync
  const rename = fsImpl.promises.rename
  const isWorthRetrying = (error, startedAt) =>
    LOCKED.has(error?.code) && Date.now() - startedAt < timeoutMs

  fsImpl.renameSync = (from, to) => {
    const startedAt = Date.now()
    for (;;) {
      try {
        return renameSync(from, to)
      } catch (error) {
        if (!isWorthRetrying(error, startedAt)) throw error
        sleepSync(RETRY_DELAY_MS)
      }
    }
  }
  fsImpl.promises.rename = async (from, to) => {
    const startedAt = Date.now()
    for (;;) {
      try {
        return await rename(from, to)
      } catch (error) {
        if (!isWorthRetrying(error, startedAt)) throw error
        await sleep(RETRY_DELAY_MS)
      }
    }
  }
}
