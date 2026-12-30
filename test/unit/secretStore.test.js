import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createSecretStore, ENCRYPTED_PREFIX } from '../../src/main/secretStore'
import { isRendererSettingKey, isValidRendererSetting } from '../../src/main/settingsAllowList'

function fakeSaver() {
  const data = {}
  return {
    data,
    save: vi.fn(async (k, v) => {
      data[k] = v
    }),
    load: vi.fn(async (k) => data[k] || ''),
    delete: vi.fn(async (k) => delete data[k])
  }
}

// Reversible fake "encryption" so tests can assert the stored value is not the plaintext.
function fakeSafeStorage(available = true) {
  return {
    isAsyncEncryptionAvailable: vi.fn(async () => available),
    encryptStringAsync: vi.fn(async (s) => Buffer.from(`v11${s.split('').reverse().join('')}`)),
    decryptStringAsync: vi.fn(async (b) => {
      const s = b.toString()
      if (!s.startsWith('v11')) throw new Error('bad ciphertext')
      return { shouldReEncrypt: false, result: s.slice(3).split('').reverse().join('') }
    })
  }
}

const encryptedFor = async (value) =>
  ENCRYPTED_PREFIX + (await fakeSafeStorage().encryptStringAsync(value)).toString('base64')

function gate() {
  let open
  const opened = new Promise((resolve) => (open = resolve))
  return { open, opened }
}

const logger = { warn: vi.fn(), error: vi.fn() }
const TOKEN = 'M.C123_BAY.refresh-token-value'

let saver
beforeEach(() => {
  saver = fakeSaver()
})

describe('secretStore', () => {
  it('warns once when Linux has no keyring and Chromium falls back to its fixed key', async () => {
    const warn = vi.fn()
    const safeStorage = {
      ...fakeSafeStorage(),
      encryptStringAsync: vi.fn(async () => Buffer.from('v10fixed-key')),
      getSelectedStorageBackend: vi.fn(() => 'basic_text')
    }
    const store = createSecretStore({ saver, safeStorage, logger: { warn, error: vi.fn() } })

    await store.set('refresh-token', TOKEN)
    await store.set('refresh-token', TOKEN)

    expect(warn).toHaveBeenCalledTimes(1)
  })

  it('keeps the session until the launcher closes when the settings file cannot be written', async () => {
    saver.save.mockRejectedValue(new Error('ENOSPC: no space left on device, write'))
    const store = createSecretStore({ saver, safeStorage: fakeSafeStorage(), logger })

    await store.set('refresh-token', TOKEN)

    expect(await store.get('refresh-token')).toBe(TOKEN)
    expect(saver.data).toEqual({})
  })

  it('stores the value encrypted and reads it back', async () => {
    const store = createSecretStore({ saver, safeStorage: fakeSafeStorage(), logger })
    await store.set('refresh-token', TOKEN)
    expect(saver.data['refresh-token'].startsWith(ENCRYPTED_PREFIX)).toBe(true)
    expect(saver.data['refresh-token']).not.toContain(TOKEN)
    expect(await store.get('refresh-token')).toBe(TOKEN)
  })

  it('migrates a plaintext value from older versions', async () => {
    saver.data['refresh-token'] = TOKEN
    const store = createSecretStore({ saver, safeStorage: fakeSafeStorage(), logger })
    expect(await store.get('refresh-token')).toBe(TOKEN)
    expect(saver.data['refresh-token'].startsWith(ENCRYPTED_PREFIX)).toBe(true)
  })

  it('keeps the value in memory only when encryption is unavailable', async () => {
    saver.data['refresh-token'] = TOKEN // legacy plaintext
    const store = createSecretStore({ saver, safeStorage: fakeSafeStorage(false), logger })
    expect(await store.get('refresh-token')).toBe(TOKEN)
    expect(saver.data['refresh-token']).toBeUndefined()
    expect(await store.get('refresh-token')).toBe(TOKEN)

    await store.set('refresh-token', 'new-token-value')
    expect(saver.data['refresh-token']).toBeUndefined()
    expect(await store.get('refresh-token')).toBe('new-token-value')
  })

  it('keeps a session it cannot decrypt, for the day the keyring is unlocked again', async () => {
    const saved = await encryptedFor(TOKEN)
    saver.data['refresh-token'] = saved
    const safeStorage = fakeSafeStorage()
    safeStorage.decryptStringAsync.mockRejectedValueOnce(new Error('Error while decrypting'))

    expect(await createSecretStore({ saver, safeStorage, logger }).get('refresh-token')).toBe('')

    expect(saver.data['refresh-token']).toBe(saved)
    const afterRestart = createSecretStore({ saver, safeStorage, logger })
    expect(await afterRestart.get('refresh-token')).toBe(TOKEN)
  })

  describe('on KDE, where Electron looks for the older key in another wallet folder', () => {
    const OLD_SESSION = `${ENCRYPTED_PREFIX}${Buffer.from('v11old-key').toString('base64')}`
    const onKWallet = (decryptStringAsync) => ({
      ...fakeSafeStorage(),
      getSelectedStorageBackend: () => 'kwallet6',
      decryptStringAsync: vi.fn(decryptStringAsync),
      decryptString: vi.fn(() => TOKEN)
    })
    const wrongKey = async () => {
      throw new Error('Error while decrypting')
    }

    it.each([
      ['is refused', wrongKey],
      [
        'gives unreadable text',
        async () => ({ shouldReEncrypt: false, result: '\u0003\ufffd\u0011x' })
      ]
    ])('opens an older session when the new key %s, and saves it again', async (_how, decrypt) => {
      saver.data['refresh-token'] = OLD_SESSION
      const store = createSecretStore({ saver, safeStorage: onKWallet(decrypt), logger })

      expect(await store.get('refresh-token')).toBe(TOKEN)
      await store.settled()

      expect(saver.data['refresh-token']).toBe(await encryptedFor(TOKEN))
    })

    it('keeps the saved session when the older key gives unreadable text too', async () => {
      saver.data['refresh-token'] = OLD_SESSION
      const safeStorage = { ...onKWallet(wrongKey), decryptString: () => '\u0003\ufffd\u0011x' }
      const store = createSecretStore({ saver, safeStorage, logger })

      expect(await store.get('refresh-token')).toBe('')
      await store.settled()

      expect(saver.data['refresh-token']).toBe(OLD_SESSION)
    })

    it('asks for a new sign-in once Electron has removed the older API', async () => {
      saver.data['refresh-token'] = OLD_SESSION
      const safeStorage = { ...onKWallet(wrongKey), decryptString: undefined }
      const store = createSecretStore({ saver, safeStorage, logger })

      expect(await store.get('refresh-token')).toBe('')
    })
  })

  it('lets a new sign-in replace a corrupted session', async () => {
    saver.data['refresh-token'] = `${ENCRYPTED_PREFIX}${Buffer.from('garbage').toString('base64')}`
    const store = createSecretStore({ saver, safeStorage: fakeSafeStorage(), logger })
    expect(await store.get('refresh-token')).toBe('')

    await store.set('refresh-token', TOKEN)

    expect(saver.data['refresh-token']).toBe(await encryptedFor(TOKEN))
  })

  it('keeps the session in memory when the keyring is there but stays locked', async () => {
    const safeStorage = {
      ...fakeSafeStorage(),
      encryptStringAsync: vi.fn(async () => Buffer.from('v10fixed-key')),
      getSelectedStorageBackend: () => 'kwallet6'
    }
    const store = createSecretStore({ saver, safeStorage, logger })

    await store.set('refresh-token', TOKEN)

    expect(await store.get('refresh-token')).toBe(TOKEN)
    expect(saver.data).toEqual({})
  })

  it('stops waiting for a keyring prompt nobody answers, and keeps the saved session', async () => {
    vi.useFakeTimers()
    try {
      const saved = await encryptedFor(TOKEN)
      saver.data['refresh-token'] = saved
      const safeStorage = {
        ...fakeSafeStorage(),
        getSelectedStorageBackend: () => 'kwallet6',
        decryptStringAsync: () => new Promise(() => {}),
        decryptString: vi.fn(() => TOKEN)
      }
      const store = createSecretStore({ saver, safeStorage, logger })

      const reading = store.get('refresh-token')
      await vi.advanceTimersByTimeAsync(60_000)

      expect(await reading).toBe('')
      expect(saver.data['refresh-token']).toBe(saved)
      // It would open a second prompt, and freeze the window while it waits.
      expect(safeStorage.decryptString).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps the session in memory when the encryption itself fails', async () => {
    const safeStorage = fakeSafeStorage()
    safeStorage.encryptStringAsync.mockRejectedValue(new Error('Error while encrypting'))
    const store = createSecretStore({ saver, safeStorage, logger })

    await store.set('refresh-token', TOKEN)

    expect(await store.get('refresh-token')).toBe(TOKEN)
    expect(saver.data).toEqual({})
  })

  it('saves the session again when a better key is available', async () => {
    saver.data['refresh-token'] = `${ENCRYPTED_PREFIX}${Buffer.from('v10old').toString('base64')}`
    const safeStorage = fakeSafeStorage()
    safeStorage.decryptStringAsync.mockResolvedValue({ shouldReEncrypt: true, result: TOKEN })
    const store = createSecretStore({ saver, safeStorage, logger })

    expect(await store.get('refresh-token')).toBe(TOKEN)
    await store.settled()

    expect(saver.data['refresh-token']).toBe(await encryptedFor(TOKEN))
  })

  it('keeps the old copy when saving it again with a better key fails', async () => {
    const saved = `${ENCRYPTED_PREFIX}${Buffer.from('v10old').toString('base64')}`
    saver.data['refresh-token'] = saved
    const safeStorage = fakeSafeStorage()
    safeStorage.decryptStringAsync.mockResolvedValue({ shouldReEncrypt: true, result: TOKEN })
    safeStorage.encryptStringAsync.mockRejectedValue(new Error('Error while encrypting'))
    const store = createSecretStore({ saver, safeStorage, logger })

    expect(await store.get('refresh-token')).toBe(TOKEN)
    await store.settled()

    expect(saver.data['refresh-token']).toBe(saved)
  })

  it('returns empty when encryption becomes unavailable for an encrypted value', async () => {
    saver.data['refresh-token'] = `${ENCRYPTED_PREFIX}abcd`
    const store = createSecretStore({ saver, safeStorage: fakeSafeStorage(false), logger })
    expect(await store.get('refresh-token')).toBe('')
  })

  it('delete and empty set remove the value', async () => {
    const store = createSecretStore({ saver, safeStorage: fakeSafeStorage(), logger })
    await store.set('refresh-token', TOKEN)
    await store.delete('refresh-token')
    expect(await store.get('refresh-token')).toBe('')
    await store.set('refresh-token', TOKEN)
    await store.set('refresh-token', '')
    expect(saver.data['refresh-token']).toBeUndefined()
  })
})

describe('secretStore with calls that overlap', () => {
  it('keeps the last value when an older save finishes after it', async () => {
    const slow = gate()
    const safeStorage = fakeSafeStorage()
    const { encryptStringAsync } = fakeSafeStorage()
    safeStorage.encryptStringAsync.mockImplementationOnce(async (s) => {
      await slow.opened
      return encryptStringAsync(s)
    })
    const store = createSecretStore({ saver, safeStorage, logger })

    const older = store.set('refresh-token', 'older-token')
    await vi.waitFor(() => expect(safeStorage.encryptStringAsync).toHaveBeenCalled())
    await store.set('refresh-token', TOKEN)
    slow.open()
    await older

    expect(saver.data['refresh-token']).toBe(await encryptedFor(TOKEN))
    expect(await store.get('refresh-token')).toBe(TOKEN)
  })

  it('stays signed out when the player signs out during a save', async () => {
    const slow = gate()
    const safeStorage = fakeSafeStorage()
    safeStorage.encryptStringAsync.mockImplementation(async () => {
      await slow.opened
      return Buffer.from('v11late')
    })
    const store = createSecretStore({ saver, safeStorage, logger })

    const saving = store.set('refresh-token', TOKEN)
    await store.delete('refresh-token')
    slow.open()
    await saving

    expect(saver.data).toEqual({})
    expect(await store.get('refresh-token')).toBe('')
  })

  it('does not hand out a session deleted while it was being decrypted', async () => {
    const slow = gate()
    saver.data['refresh-token'] = await encryptedFor(TOKEN)
    const safeStorage = fakeSafeStorage()
    safeStorage.decryptStringAsync.mockImplementation(async () => {
      await slow.opened
      return { shouldReEncrypt: true, result: TOKEN }
    })
    const store = createSecretStore({ saver, safeStorage, logger })

    const reading = store.get('refresh-token')
    await vi.waitFor(() => expect(safeStorage.decryptStringAsync).toHaveBeenCalled())
    await store.delete('refresh-token')
    slow.open()

    expect(await reading).toBe('')
    await store.settled()
    expect(saver.data).toEqual({})
  })

  it('stays signed out when the player signs out while the session gets a better key', async () => {
    const slow = gate()
    saver.data['refresh-token'] = await encryptedFor(TOKEN)
    const safeStorage = fakeSafeStorage()
    safeStorage.decryptStringAsync.mockResolvedValue({ shouldReEncrypt: true, result: TOKEN })
    safeStorage.encryptStringAsync.mockImplementation(async () => {
      await slow.opened
      return Buffer.from('v11late')
    })
    const store = createSecretStore({ saver, safeStorage, logger })

    await store.get('refresh-token')
    await store.delete('refresh-token')
    slow.open()
    await store.settled()

    expect(saver.data).toEqual({})
  })

  it('reads the new value while it is still being saved', async () => {
    const slow = gate()
    saver.data['refresh-token'] = await encryptedFor('previous-token')
    const safeStorage = fakeSafeStorage()
    safeStorage.encryptStringAsync.mockImplementation(async () => {
      await slow.opened
      return Buffer.from('v11late')
    })
    const store = createSecretStore({ saver, safeStorage, logger })

    const saving = store.set('refresh-token', TOKEN)

    expect(await store.get('refresh-token')).toBe(TOKEN)
    slow.open()
    await saving
  })

  it('says it is saving until the value is in the file', async () => {
    const store = createSecretStore({ saver, safeStorage: fakeSafeStorage(), logger })

    store.set('refresh-token', TOKEN)
    expect(store.isSaving()).toBe(true)
    await store.settled()

    expect(store.isSaving()).toBe(false)
    expect(saver.data['refresh-token']).toBe(await encryptedFor(TOKEN))
  })

  it('never logs the session, even when every step fails', async () => {
    const log = { warn: vi.fn(), error: vi.fn() }
    const leak = new SyntaxError(`Unexpected token in JSON: "${TOKEN}"`)
    const safeStorage = fakeSafeStorage()
    saver.data['refresh-token'] = await encryptedFor(TOKEN)
    safeStorage.decryptStringAsync.mockRejectedValue(leak)
    saver.save.mockRejectedValue(leak)
    const store = createSecretStore({ saver, safeStorage, logger: log })

    await store.get('refresh-token')
    await store.set('refresh-token', TOKEN)
    safeStorage.encryptStringAsync.mockRejectedValue(leak)
    await store.set('refresh-token', TOKEN)

    expect(log.warn.mock.calls.length + log.error.mock.calls.length).toBeGreaterThan(2)
    expect(JSON.stringify([log.warn.mock.calls, log.error.mock.calls])).not.toContain(TOKEN)
  })
})

describe('renderer settings allow-list', () => {
  it('allows the player preferences only', () => {
    for (const key of [
      'lang',
      'theme',
      'allocatedRam',
      'keepLauncherOpen',
      'animations',
      'slideshow',
      'scene'
    ]) {
      expect(isRendererSettingKey(key)).toBe(true)
    }
    expect(isRendererSettingKey('lang')).toBe(true)
    expect(isRendererSettingKey('theme')).toBe(true)
    expect(isRendererSettingKey('allocatedRam')).toBe(true)
    expect(isRendererSettingKey('refresh-token')).toBe(false)
    expect(isRendererSettingKey('__proto__')).toBe(false)
    expect(isRendererSettingKey('constructor')).toBe(false)
    expect(isRendererSettingKey(undefined)).toBe(false)
  })

  it('validates values', () => {
    expect(isValidRendererSetting('lang', 'fr')).toBe(true)
    expect(isValidRendererSetting('lang', 'de')).toBe(false)
    expect(isValidRendererSetting('allocatedRam', 6)).toBe(true)
    expect(isValidRendererSetting('allocatedRam', '6')).toBe(true)
    expect(isValidRendererSetting('allocatedRam', 0)).toBe(false)
    expect(isValidRendererSetting('allocatedRam', 1.5)).toBe(false)
    expect(isValidRendererSetting('allocatedRam', 'abc')).toBe(false)
    expect(isValidRendererSetting('theme', 'light')).toBe(true)
    expect(isValidRendererSetting('theme', 'neon')).toBe(false)
    expect(isValidRendererSetting('keepLauncherOpen', 'off')).toBe(true)
    expect(isValidRendererSetting('keepLauncherOpen', false)).toBe(false)
    expect(isValidRendererSetting('animations', 'on')).toBe(true)
    expect(isValidRendererSetting('animations', 1)).toBe(false)
    expect(isValidRendererSetting('slideshow', 'off')).toBe(true)
    expect(isValidRendererSetting('slideshow', null)).toBe(false)
    expect(isValidRendererSetting('scene', 'beehive')).toBe(true)
    expect(isValidRendererSetting('scene', '../etc')).toBe(false)
    expect(isValidRendererSetting('scene', 'x'.repeat(40))).toBe(false)
    expect(isValidRendererSetting('refresh-token', 'x')).toBe(false)
  })
})
