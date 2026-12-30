import { EventEmitter } from 'events'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  store: new Map(),
  auth: { refresh: vi.fn(), launch: vi.fn() },
  addNotification: vi.fn(),
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }
}))

vi.mock('msmc', () => ({
  Auth: vi.fn(function () {
    mocks.auth.createLink = () => 'https://login.live.com/oauth20_authorize.srf?mkt=en-US'
    return mocks.auth
  })
}))
vi.mock('electron', async () => {
  const { EventEmitter: Emitter } = await import('events')
  mocks.app = Object.assign(new Emitter(), { getLocale: () => 'en-US' })
  return { app: mocks.app }
})
vi.mock('../../src/main/index.js', () => ({
  logger: mocks.logger,
  addNotification: mocks.addNotification
}))
vi.mock('../../src/main/ipcHandlers/nexusSaverHandler', () => ({
  saverKeys: { REFRESH_TOKEN: 'refreshToken' },
  secretStore: {
    get: vi.fn(async (key) => mocks.store.get(key) ?? null),
    set: vi.fn(async (key, value) => mocks.store.set(key, value)),
    delete: vi.fn((key) => mocks.store.delete(key))
  }
}))

const { launchMSAuth, logoutMSAuth } = await import('../../src/main/msAuthManager')
const { secretStore } = await import('../../src/main/ipcHandlers/nexusSaverHandler')
const { default: currentUser } = await import('../../src/main/user')

const xboxManager = (name) => ({
  save: () => 'new-refresh-token',
  getMinecraft: async () => ({ mclc: () => ({ name, access_token: 'x' }) })
})

beforeEach(() => {
  mocks.store.clear()
  currentUser.setIsAuth(false)
  mocks.auth.refresh.mockReset()
  mocks.auth.launch.mockReset()
  mocks.addNotification.mockReset()
})

describe('launchMSAuth', () => {
  it('returns null without opening a login window when there is no saved session and no re-ask', async () => {
    const result = await launchMSAuth(false)

    expect(result).toBeNull()
    expect(mocks.auth.launch).not.toHaveBeenCalled()
  })

  it('signs in from the saved refresh token and stores the rotated one', async () => {
    mocks.store.set('refreshToken', 'old')
    mocks.auth.refresh.mockResolvedValue(xboxManager('Steve'))

    const result = await launchMSAuth(false)

    expect(result.name).toBe('Steve')
    expect(mocks.store.get('refreshToken')).toBe('new-refresh-token')
    expect(currentUser.getIsAuth()).toBe(true)
  })

  it('signs in without waiting for the keyring to save the session', async () => {
    secretStore.set.mockReturnValueOnce(new Promise(() => {}))
    mocks.auth.launch.mockResolvedValue(xboxManager('Alex'))

    expect((await launchMSAuth(true)).name).toBe('Alex')
  })

  it('opens the Microsoft window when asked to and nothing is saved', async () => {
    mocks.auth.launch.mockResolvedValue(xboxManager('Alex'))

    await launchMSAuth(true)

    expect(currentUser.getName()).toBe('Alex')
  })

  it.each([
    ['fr', 'fr-FR'],
    ['en', 'en-US']
  ])('asks Microsoft for its page in the launcher language (%s)', async (lang, market) => {
    currentUser.setLang(lang)
    mocks.auth.launch.mockResolvedValue(xboxManager('Alex'))

    await launchMSAuth(true)

    expect(mocks.auth.createLink()).toContain(`mkt=${market}`)
  })

  it('notifies the user and stays logged out when the refresh fails', async () => {
    mocks.store.set('refreshToken', 'expired')
    mocks.auth.refresh.mockRejectedValue(new Error('invalid_grant'))

    const result = await launchMSAuth(false)

    expect(result).toBeUndefined()
    expect(mocks.addNotification).toHaveBeenCalledWith('notifications.login_failed', 'error')
    expect(currentUser.getIsAuth()).toBe(false)
  })
})

describe('launchMSAuth on a flaky network', () => {
  const noWait = { sleep: async () => {} }
  const dnsDown = () =>
    Object.assign(new Error('request to https://login.live.com failed'), {
      code: 'ENOTFOUND',
      hostname: 'login.live.com'
    })

  it('signs in after two DNS failures of the refresh', async () => {
    // Arrange
    mocks.store.set('refreshToken', 'old')
    mocks.auth.refresh
      .mockRejectedValueOnce(dnsDown())
      .mockRejectedValueOnce(dnsDown())
      .mockResolvedValue(xboxManager('Steve'))

    // Act
    const result = await launchMSAuth(false, noWait)

    // Assert
    expect(result.name).toBe('Steve')
  })

  it('retries a Minecraft services 503 after a good Microsoft refresh', async () => {
    // Arrange
    mocks.store.set('refreshToken', 'old')
    const flaky = xboxManager('Steve')
    const real = flaky.getMinecraft
    let fails = 1
    flaky.getMinecraft = async () => {
      if (fails-- > 0) throw { response: { status: 503 }, ts: 'error.auth.minecraft.login' }
      return real()
    }
    mocks.auth.refresh.mockResolvedValue(flaky)

    // Act
    const result = await launchMSAuth(false, noWait)

    // Assert
    expect(result.name).toBe('Steve')
  })

  it('throws the network error to the launch instead of a "login failed" toast', async () => {
    // Arrange
    mocks.store.set('refreshToken', 'old')
    mocks.auth.refresh.mockRejectedValue(dnsDown())

    // Act
    const error = await launchMSAuth(true, { ...noWait, throwOnNetworkError: true }).catch((e) => e)

    // Assert
    expect(error.code).toBe('ENOTFOUND')
    expect(mocks.addNotification).not.toHaveBeenCalled()
    expect(mocks.store.get('refreshToken')).toBe('old')
  })
})

describe('launchMSAuth when the player cannot sign in', () => {
  const microsoftWindow = () =>
    Object.assign(new EventEmitter(), {
      webContents: new EventEmitter(),
      focus: vi.fn(),
      close: vi.fn()
    })

  it.each([
    ['error.gui.closed', 'login_cancelled', 'msg'],
    [{ ts: 'error.auth.minecraft.profile' }, 'login_no_minecraft', 'error'],
    [{ ts: 'error.auth.xsts.userNotFound' }, 'login_no_xbox', 'error'],
    [{ ts: 'error.auth.xsts.child' }, 'login_child', 'error'],
    [{ ts: 'error.auth.xsts.bannedCountry' }, 'login_failed', 'error']
  ])('explains %j with %s', async (failure, key, type) => {
    mocks.auth.launch.mockRejectedValue(failure)

    await launchMSAuth(true)

    expect(mocks.addNotification.mock.calls).toEqual([[`notifications.${key}`, type]])
  })

  it('forgets an account without Minecraft so that the next click can pick another one', async () => {
    const noLicence = xboxManager('Steve')
    noLicence.getMinecraft = async () => {
      throw { ts: 'error.auth.minecraft.profile', response: { status: 404 } }
    }
    mocks.auth.launch.mockResolvedValue(noLicence)

    await launchMSAuth(true)

    expect(mocks.store.has('refreshToken')).toBe(false)
  })

  it('opens the Microsoft window when the saved session has expired', async () => {
    mocks.store.set('refreshToken', 'expired')
    mocks.auth.refresh.mockRejectedValue({ ts: 'error.auth.microsoft', response: { status: 400 } })
    mocks.auth.launch.mockResolvedValue(xboxManager('Alex'))

    const result = await launchMSAuth(true)

    expect(result.name).toBe('Alex')
    expect(mocks.addNotification).not.toHaveBeenCalled()
  })

  it('brings the open Microsoft window to the front on a second click', async () => {
    const window = microsoftWindow()
    let finish
    mocks.auth.launch.mockImplementation(() => {
      mocks.app.emit('browser-window-created', {}, window)
      return new Promise((resolve) => (finish = resolve))
    })

    const first = launchMSAuth(true)
    await vi.waitFor(() => expect(finish).toBeDefined())
    const second = launchMSAuth(true)
    finish(xboxManager('Alex'))
    await Promise.all([first, second])

    expect(mocks.auth.launch).toHaveBeenCalledTimes(1)
    expect(window.focus).toHaveBeenCalled()
  })

  it('reports a network problem when the Microsoft page cannot load', async () => {
    const window = microsoftWindow()
    mocks.auth.launch.mockImplementation(() => {
      mocks.app.emit('browser-window-created', {}, window)
      return new Promise((_resolve, reject) => {
        window.close.mockImplementation(() => reject('error.gui.closed'))
        window.webContents.emit('did-fail-load', {}, -106, 'ERR_INTERNET_DISCONNECTED', '', true)
      })
    })

    await launchMSAuth(true)

    expect(mocks.addNotification).toHaveBeenCalledWith(
      expect.stringMatching(/^notifications\.network_/),
      'error',
      { host: 'login.live.com' }
    )
  })
})

describe('logoutMSAuth', () => {
  it('forgets the refresh token and marks the user logged out', () => {
    mocks.store.set('refreshToken', 'old')
    currentUser.setIsAuth(true)

    logoutMSAuth()

    expect(mocks.store.has('refreshToken')).toBe(false)
    expect(currentUser.getIsAuth()).toBe(false)
  })
})
