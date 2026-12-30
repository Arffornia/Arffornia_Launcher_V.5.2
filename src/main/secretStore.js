// Encrypted storage for credentials on top of Nexus_Saver, using Electron's asynchronous safeStorage
// (DPAPI on Windows, Keychain on macOS, the Secret Service / kwallet on Linux). It also reads what
// the synchronous API of older launchers wrote.

export const ENCRYPTED_PREFIX = 'enc:v1:'

// Chromium's tag for its fixed key on Linux, used when no keyring answered.
const LINUX_FIXED_KEY_TAG = 'v10'

// Long enough to type a keyring password. Electron itself waits for the prompt forever.
const KEYRING_TIMEOUT_MS = 60_000

function withKeyringTimeout(answer) {
  let timer
  const timeout = new Promise((_resolve, reject) => {
    const error = Object.assign(new Error('The keyring did not answer'), {
      code: 'KEYRING_TIMEOUT'
    })
    timer = setTimeout(reject, KEYRING_TIMEOUT_MS, error)
  })
  return Promise.race([answer, timeout]).finally(() => clearTimeout(timer))
}

// A wrong key passes the padding check once in 256 times and gives noise. Every session is ASCII.
const isReadable = (text) => /^[\x20-\x7e]*$/.test(text)

// JSON and keyring errors can quote what they were reading: only their kind is logged.
const kindOf = (err) => err?.code ?? err?.name ?? 'unknown error'

/**
 * @param {object} deps
 * @param {{ save(k: string, v: string): any, load(k: string): any, delete(k: string): any }} deps.saver
 * @param {Pick<Electron.SafeStorage, 'isAsyncEncryptionAvailable' | 'encryptStringAsync' | 'decryptStringAsync'> & Partial<Electron.SafeStorage>} deps.safeStorage
 * @param {{ warn(m: string): void, error(m: string): void }} deps.logger
 */
export function createSecretStore({ saver, safeStorage, logger }) {
  // Values being saved, and those that cannot be: the latter last until the launcher closes.
  const memory = new Map()
  // The last call wins: a slower, older one sees that its version is outdated and writes nothing.
  const versions = new Map()
  const saves = new Set()
  let isFixedKeyReported = false

  const versionOf = (key) => versions.get(key) ?? 0
  const nextVersion = (key) => {
    versions.set(key, versionOf(key) + 1)
    return versionOf(key)
  }

  function track(save) {
    saves.add(save)
    const forget = () => saves.delete(save)
    save.then(forget, forget)
    return save
  }

  function isFixedLinuxKey(encrypted) {
    const isLinux = typeof safeStorage.getSelectedStorageBackend === 'function'
    return isLinux && encrypted.subarray(0, 3).toString() === LINUX_FIXED_KEY_TAG
  }

  // Players without any keyring would have to sign in at every start, so their session is saved even
  // so. Where there is a keyring that stayed locked, the fixed key must not stand in for it.
  function acceptsFixedKey() {
    if (safeStorage.getSelectedStorageBackend() !== 'basic_text') return false
    if (!isFixedKeyReported) {
      isFixedKeyReported = true
      logger.warn('No OS keyring found: the saved session is only protected by file permissions')
    }
    return true
  }

  async function encrypt(value) {
    try {
      if (!(await safeStorage.isAsyncEncryptionAvailable())) return null
      const encrypted = await safeStorage.encryptStringAsync(value)
      if (isFixedLinuxKey(encrypted) && !acceptsFixedKey()) return null
      return ENCRYPTED_PREFIX + encrypted.toString('base64')
    } catch (err) {
      logger.warn(`Could not encrypt the session: ${kindOf(err)}`)
      return null
    }
  }

  // On KDE the asynchronous API looks for its key in another wallet folder than the synchronous one,
  // so it cannot open the sessions of older launchers: https://github.com/electron/electron/issues/55760
  // Electron 46 removes decryptString: players who skipped every version in between sign in again.
  function decryptOlderKWalletSession(encrypted) {
    if (!safeStorage.getSelectedStorageBackend?.().startsWith('kwallet')) return null
    if (typeof safeStorage.decryptString !== 'function') return null
    try {
      return safeStorage.decryptString(encrypted)
    } catch {
      return null
    }
  }

  async function decrypt(encrypted) {
    let failure
    try {
      const decrypted = await withKeyringTimeout(safeStorage.decryptStringAsync(encrypted))
      if (isReadable(decrypted.result)) return decrypted
      failure = new Error('Decrypted with the wrong key')
    } catch (err) {
      if (err.code === 'KEYRING_TIMEOUT') throw err
      failure = err
    }
    const result = decryptOlderKWalletSession(encrypted)
    if (result === null || !isReadable(result)) throw failure
    return { result, shouldReEncrypt: true }
  }

  async function encryptAndSave(key, value, version) {
    const encrypted = await encrypt(value)
    if (versionOf(key) !== version) return
    if (encrypted === null) {
      logger.warn('OS encryption unavailable: the session will not be remembered after restart')
      await saver.delete(key)
      return
    }
    try {
      await saver.save(key, encrypted)
    } catch (err) {
      // A full disk must not refuse a sign-in that worked: the install that follows says it is full.
      logger.warn(`Could not save the session, it lasts until the launcher closes: ${kindOf(err)}`)
      return
    }
    if (versionOf(key) === version) memory.delete(key)
  }

  async function saveWithBetterKey(key, value, version) {
    const encrypted = await encrypt(value)
    if (encrypted === null || versionOf(key) !== version) return
    try {
      await saver.save(key, encrypted)
    } catch (err) {
      logger.warn(`Could not save the session with the new key: ${kindOf(err)}`)
    }
  }

  async function set(key, value) {
    if (typeof value !== 'string' || value === '') {
      await remove(key)
      return
    }
    memory.set(key, value)
    await track(encryptAndSave(key, value, nextVersion(key)))
  }

  async function get(key) {
    if (memory.has(key)) return memory.get(key)

    const version = versionOf(key)
    const stored = await saver.load(key)
    if (versionOf(key) !== version) return get(key)
    if (typeof stored !== 'string' || stored === '') return ''

    if (!stored.startsWith(ENCRYPTED_PREFIX)) {
      // Plaintext value written by an older launcher version: migrate it.
      await set(key, stored)
      return versionOf(key) === version + 1 ? stored : get(key)
    }

    let decrypted
    try {
      if (!(await withKeyringTimeout(safeStorage.isAsyncEncryptionAvailable()))) {
        logger.warn('OS encryption unavailable: cannot read the saved session')
        return ''
      }
      decrypted = await decrypt(Buffer.from(stored.slice(ENCRYPTED_PREFIX.length), 'base64'))
    } catch (err) {
      // Kept in the file: Electron reports a locked keyring like a corrupted value, and the session
      // opens again once the keyring does. A new sign-in replaces it.
      logger.error(`Could not decrypt the saved session, a new login is needed: ${kindOf(err)}`)
      return versionOf(key) === version ? '' : get(key)
    }
    if (versionOf(key) !== version) return get(key)
    if (decrypted.shouldReEncrypt) track(saveWithBetterKey(key, decrypted.result, version))
    return decrypted.result
  }

  // Nothing is awaited before the file is changed: closing the launcher right after a sign-out
  // cannot bring the session back.
  async function remove(key) {
    nextVersion(key)
    memory.delete(key)
    await saver.delete(key)
  }

  return {
    get,
    set,
    delete: remove,
    isSaving: () => saves.size > 0,
    settled: () => Promise.allSettled(saves)
  }
}
