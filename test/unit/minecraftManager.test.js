import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({
  isJavaRunning: false,
  gamesStarted: 0,
  isServerClosed: vi.fn(),
  launchMSAuth: vi.fn(),
  launchResult: null,
  clients: [],
  downloadNeoforge: vi.fn(async () => '/tmp/neoforge-installer.jar'),
  nexusJavaInstalled: true,
  downloadAndExtract: vi.fn(),
  syncPack: vi.fn(),
  peekPack: vi.fn(),
  sent: [],
  notifications: [],
  allocatedRam: '',
  seedGameLanguage: vi.fn(),
  keepLauncherOpen: '',
  window: null,
  totalGb: 16,
  splash: { watch: vi.fn(), hide: vi.fn() },
  openLaunchSplash: vi.fn(),
  splashOpenedBeforeSpawn: null,
  appVersion: '5.2.3'
}))

vi.mock('electron', () => ({ app: { getVersion: () => m.appVersion } }))

vi.mock('../../src/main/index.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
  addNotification: (message, type, params = {}, options = {}) =>
    m.notifications.push({ message, type, params, options }),
  getMainWindow: () => m.window
}))
vi.mock('../../src/main/ipc', () => ({ handle: vi.fn() }))
vi.mock('../../src/main/gameLanguage', () => ({ seedGameLanguage: m.seedGameLanguage }))
vi.mock('../../src/main/launchSplash', () => ({ openLaunchSplash: m.openLaunchSplash }))
vi.mock('../../src/main/user', () => ({ default: { getLang: () => 'fr' } }))
vi.mock('../../src/main/ipcHandlers/nexusSaverHandler', () => ({
  saver: {
    load: vi.fn(async (key) =>
      key === 'allocatedRam' ? m.allocatedRam : key === 'keepLauncherOpen' ? m.keepLauncherOpen : ''
    )
  }
}))
vi.mock('os', async (importOriginal) => {
  const real = await importOriginal()
  const totalmem = () => m.totalGb * 1024 ** 3
  return { ...real, totalmem, default: { ...real, totalmem } }
})
vi.mock('../../src/main/msAuthManager', () => ({ launchMSAuth: m.launchMSAuth }))
vi.mock('../../src/main/neoforgeDownloader', () => ({ downloadNeoforge: m.downloadNeoforge }))
vi.mock('../../src/main/utils', () => ({ getArchType: () => 'x64', getOsType: () => 'linux' }))
vi.mock('@arffornia/nexus_java', () => ({
  NexusJava: class {
    isJavaInstalled() {
      return m.nexusJavaInstalled
    }
    downloadAndExtract() {
      return m.downloadAndExtract()
    }
    getJavaPath() {
      return '/java/bin/java'
    }
  },
  JavaType: { JRE: 'jre' },
  JavaVersionInfo: class {}
}))
vi.mock('../../src/main/diskSpace', async (importOriginal) => ({
  ...(await importOriginal()),
  missingDiskGb: (_dirs, { neededGb = 3 } = {}) => Math.max(0, Math.ceil(neededGb - m.freeGb))
}))
vi.mock('../../src/main/serverClosed', () => ({ isServerClosed: m.isServerClosed }))
vi.mock('../../src/main/runningProgram', () => ({ isProgramRunning: () => m.isJavaRunning }))
vi.mock('../../src/main/packSync', () => ({
  syncPack: m.syncPack,
  peekPack: m.peekPack,
  PACK_CACHE_FILE: '.arffornia/verified-pack.json'
}))
vi.mock('minecraft-launcher-core', async () => {
  const { EventEmitter } = await import('events')
  return {
    Client: class extends EventEmitter {
      constructor() {
        super()
        m.clients.push(this)
      }
      async launch(opts) {
        this.opts = opts
        const launchError = m.launchErrors.shift()
        if (launchError) {
          this.emit('launch-error', launchError)
          return null
        }
        if (!m.launchResult) return null
        m.splashOpenedBeforeSpawn = m.openLaunchSplash.mock.calls.length > 0
        this.emit('arguments', ['-Xmx4G'])
        return this.startMinecraft(['-Xmx4G'])
      }
      startMinecraft() {
        m.gamesStarted++
        return m.launchResult
      }
    }
  }
})

const auth = {
  access_token: 'token-value-123',
  uuid: 'abcdef0123456789',
  name: 'Steve',
  meta: { xuid: '1234567' }
}

let launchMC
beforeEach(async () => {
  vi.resetModules()
  m.clients.length = 0
  m.sent.length = 0
  m.notifications.length = 0
  m.launchResult = null
  m.launchErrors = []
  m.isJavaRunning = false
  m.gamesStarted = 0
  m.isServerClosed.mockReset().mockResolvedValue(false)
  m.freeGb = 100
  m.peekPack.mockReset().mockResolvedValue('launcher')
  m.splashOpenedBeforeSpawn = null
  m.allocatedRam = ''
  m.keepLauncherOpen = ''
  let minimized = false
  m.window = {
    webContents: { send: (channel, data) => m.sent.push({ channel, data }) },
    isDestroyed: () => false,
    isMinimized: () => minimized,
    minimize: vi.fn(() => (minimized = true)),
    restore: vi.fn(() => (minimized = false))
  }
  m.totalGb = 16
  m.launchMSAuth.mockReset()
  m.downloadNeoforge.mockClear()
  m.syncPack.mockReset().mockResolvedValue({ source: 'online', failures: [], network: null })
  m.splash.watch.mockClear()
  m.splash.hide.mockClear()
  m.openLaunchSplash.mockReset().mockReturnValue(m.splash)
  ;({ launchMC } = await import('../../src/main/minecraftManager'))
})

const gameStates = () => m.sent.filter((s) => s.channel === 'gameRunningState').map((s) => s.data)
const runningStates = () =>
  gameStates()
    .map((s) => s.isRunning)
    .filter((isRunning, i, all) => isRunning !== all[i - 1])

describe('launchMC', () => {
  it('tells the game its version, for problem reports sent from inside the game', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }

    await launchMC()

    expect(m.clients[0].opts.customArgs).toEqual(['-Darffornia.launcher.version=5.2.3'])
  })

  it('keeps the launcher open while playing when nothing is saved', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }

    await launchMC()

    expect(m.window.minimize).not.toHaveBeenCalled()
  })

  it('minimizes the launcher when the game starts and restores it when the game exits, if asked', async () => {
    m.keepLauncherOpen = 'off'
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }

    await launchMC()
    expect(m.window.minimize).toHaveBeenCalledTimes(1)
    m.clients[0].emit('close', 0)

    expect(m.window.restore).toHaveBeenCalledTimes(1)
  })

  it('aborts before any download when login fails', async () => {
    m.launchMSAuth.mockResolvedValue(null)
    await launchMC()
    expect(m.downloadNeoforge).not.toHaveBeenCalled()
    expect(m.syncPack).not.toHaveBeenCalled()
    expect(m.clients).toHaveLength(0)
    expect(runningStates()).toEqual([true, false])
  })

  it('aborts when login resolves undefined (auth error path)', async () => {
    m.launchMSAuth.mockResolvedValue(undefined)
    await launchMC()
    expect(m.downloadNeoforge).not.toHaveBeenCalled()
    expect(runningStates()).toEqual([true, false])
  })

  it('passes the resolved authorization to MCLC', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }
    await launchMC()
    expect(m.clients[0].opts.authorization).toBe(auth)
    expect(runningStates()).toEqual([true])
  })

  it('raises the MCLC download pool above its default of two sockets', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }
    await launchMC()
    expect(m.clients[0].opts.overrides.maxSockets).toBeGreaterThan(2)
  })

  it('ignores a second click on Play while the game is starting', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 1 }

    await Promise.all([launchMC(), launchMC()])

    expect(m.clients).toHaveLength(1)
    expect(m.notifications).toEqual([])
  })

  it('does not start a second game when a reopened launcher finds one running', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 1 }
    m.isJavaRunning = true

    await launchMC()

    expect(m.clients.filter((client) => client.opts)).toEqual([])
    expect(m.syncPack).not.toHaveBeenCalled()
    expect(m.notifications.map((n) => n.message)).toEqual(['notifications.game_already_running'])
    expect(runningStates()).toEqual([true, false])
  })

  it('resets the running state when MCLC returns null', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = null
    await launchMC()
    expect(runningStates()).toEqual([true, false])
    expect(m.notifications.some((n) => n.type === 'error')).toBe(true)
  })

  describe('when Minecraft files cannot be downloaded', () => {
    const cut = () =>
      Object.assign(
        new Error('Could not download 1.21.1.jar', {
          cause: Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })
        }),
        { requestUrl: 'https://piston-data.mojang.com/client.jar' }
      )
    beforeEach(() => {
      vi.useFakeTimers()
      m.launchMSAuth.mockResolvedValue(auth)
      m.launchResult = { pid: 42 }
    })
    afterEach(() => vi.useRealTimers())

    it('starts the game once a retry succeeds', async () => {
      m.launchErrors = [cut(), cut()]

      const launch = launchMC()
      await vi.runAllTimersAsync()
      await launch

      expect(runningStates()).toEqual([true])
    })

    it('names the unreachable service when every try fails', async () => {
      m.launchErrors = [cut(), cut(), cut(), cut()]

      const launch = launchMC()
      await vi.runAllTimersAsync()
      await launch

      expect(m.notifications).toMatchObject([
        { message: 'notifications.network_unreachable', params: { host: 'piston-data.mojang.com' } }
      ])
      expect(runningStates()).toEqual([true, false])
    })
  })

  describe('when the install cannot be written', () => {
    const noSpace = () =>
      Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' })
    beforeEach(() => m.launchMSAuth.mockResolvedValue(auth))

    it('says so when Minecraft cannot be written', async () => {
      m.launchErrors = [new Error('Could not download 1.21.1.jar', { cause: noSpace() })]

      await launchMC()

      expect(m.notifications).toMatchObject([{ message: 'notifications.disk_full' }])
    })

    it('says so when a mod cannot be written', async () => {
      const failures = [{ stage: 'download', name: 'mods/a.jar', error: noSpace().message }]
      m.syncPack.mockResolvedValue({ source: 'online', failures, network: null })

      await launchMC()

      expect(m.notifications).toMatchObject([{ message: 'notifications.disk_full' }])
    })

    it('does not blame the connection when the mods folder is refused', async () => {
      const error = "EACCES: permission denied, open '/game/mods/a.jar.part'"
      const failures = [{ stage: 'download', name: 'mods/a.jar', error }]
      m.syncPack.mockResolvedValue({ source: 'online', failures, network: null })

      await launchMC()

      expect(m.notifications).toMatchObject([
        { message: 'notifications.folder_not_writable', options: { action: 'retry_launch' } }
      ])
    })

    it('says how much to free before downloading anything', async () => {
      m.freeGb = 1

      await launchMC()

      expect(m.notifications).toMatchObject([
        { message: 'notifications.disk_space_low', params: { size: 2 } }
      ])
      expect(m.downloadNeoforge).not.toHaveBeenCalled()
      expect(runningStates()).toEqual([true, false])
    })

    it('installs the small pack where the full one would not fit', async () => {
      m.freeGb = 2.5
      m.launchResult = { pid: 1 }
      m.peekPack.mockResolvedValue('demo-launcher')

      await launchMC()

      expect(m.notifications).toEqual([])
      expect(m.syncPack).toHaveBeenCalled()
    })
  })

  it('opens the splash for the game folder when MCLC spawns Java', async () => {
    // Arrange
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }

    // Act
    await launchMC()

    // Assert
    const { launcherSettings } = await import('../../src/main/launcherSettings')
    expect(m.openLaunchSplash).toHaveBeenCalledWith({ gameDir: launcherSettings.GAME_DIR })
    expect(m.splash.watch).toHaveBeenCalledWith(m.clients[0])
    expect(m.splash.hide).not.toHaveBeenCalled()
  })

  it('gives the launcher language to the first game', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }

    await launchMC()

    expect(m.seedGameLanguage).toHaveBeenCalledWith(expect.any(String), 'fr')
  })

  it('keeps the splash closed during the MCLC asset check', async () => {
    // Arrange
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }

    // Act
    await launchMC()

    // Assert
    expect(m.splashOpenedBeforeSpawn).toBe(false)
  })

  it('says the game is only starting until Java is spawned', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }

    await launchMC()

    expect(gameStates()).toEqual([
      { isRunning: true, isStarting: true, isInstalling: false },
      { isRunning: true, isStarting: false, isInstalling: false }
    ])
  })

  it('does not open the splash when MCLC cannot start the game', async () => {
    // Arrange
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = null

    // Act
    await launchMC()

    // Assert
    expect(m.openLaunchSplash).not.toHaveBeenCalled()
  })

  it.each([
    [4, ['notifications.low_memory']],
    [7.8, []]
  ])('warns before the launch only when the PC is small (%d GB)', async (totalGb, expected) => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }
    m.totalGb = totalGb

    await launchMC()

    expect(m.notifications.map((n) => n.message)).toEqual(expected)
    expect(runningStates()[0]).toBe(true)
  })

  it('does not open the splash when login fails', async () => {
    // Arrange
    m.launchMSAuth.mockResolvedValue(null)

    // Act
    await launchMC()

    // Assert
    expect(m.openLaunchSplash).not.toHaveBeenCalled()
  })

  it('allows a new launch after a failed one', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    await launchMC()
    m.launchResult = { pid: 1 }
    await launchMC()
    expect(m.clients).toHaveLength(2)
  })

  it('resets the running state when the game closes', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }
    await launchMC()
    m.clients[0].emit('close', 0)
    expect(runningStates()).toEqual([true, false])
  })

  it('redacts credentials from MCLC debug output', async () => {
    const { logger } = await import('../../src/main/index.js')
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }
    await launchMC()
    m.clients[0].emit(
      'debug',
      `[MCLC]: Launching with arguments --accessToken ${auth.access_token} --xuid 1234567`
    )
    const line = logger.debug.mock.calls.at(-1)[0]
    expect(line).not.toContain(auth.access_token)
    expect(line).not.toContain('1234567')
  })

  it('uses the saved RAM setting', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 1 }
    m.allocatedRam = '6'
    await launchMC()
    expect(m.clients[0].opts.memory).toEqual({ max: '6G', min: '2G' })
  })

  it('caps the RAM setting below total memory', async () => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 1 }
    m.allocatedRam = 8
    m.totalGb = 8
    await launchMC()
    expect(m.clients[0].opts.memory).toEqual({ max: '6G', min: '2G' })
  })

  it('names the unreachable host and offers a retry when the mod list cannot be fetched', async () => {
    // Arrange
    m.launchMSAuth.mockResolvedValue(auth)
    m.syncPack.mockRejectedValue(
      Object.assign(new Error('getaddrinfo ENOTFOUND test.arffornia.com'), {
        code: 'ENOTFOUND',
        hostname: 'test.arffornia.com'
      })
    )

    // Act
    await launchMC()

    // Assert
    expect(m.notifications).toEqual([
      {
        message: 'notifications.network_unreachable',
        type: 'error',
        params: { host: 'test.arffornia.com' },
        options: { action: 'retry_launch' }
      }
    ])
  })

  it('reports a server error, not a connection problem, on HTTP 503', async () => {
    // Arrange
    m.launchMSAuth.mockResolvedValue(auth)
    m.syncPack.mockRejectedValue(
      Object.assign(new Error('Request failed with status code 503'), {
        response: { status: 503 },
        requestUrl: 'https://test.arffornia.com/pack/config/launcher/modList.json'
      })
    )

    // Act
    await launchMC()

    // Assert
    expect(m.notifications[0]).toMatchObject({
      message: 'notifications.network_server_error',
      params: { host: 'test.arffornia.com' }
    })
  })

  it('keeps the generic message, with a retry, for errors that are not network failures', async () => {
    // Arrange
    m.launchMSAuth.mockResolvedValue(auth)
    m.syncPack.mockRejectedValue(new SyntaxError('Unexpected token < in JSON'))

    // Act
    await launchMC()

    // Assert
    expect(m.notifications).toEqual([
      {
        message: 'notifications.launch_failed',
        type: 'error',
        params: {},
        options: { action: 'retry_launch' }
      }
    ])
  })

  it('does not start the game when pack files still fail on the network after the retries', async () => {
    // Arrange
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 1 }
    m.syncPack.mockResolvedValue({
      source: 'online',
      failures: [{ stage: 'download', name: 'mods/a.jar', error: 'read ECONNRESET' }],
      network: { kind: 'unreachable', host: 'edge.forgecdn.net' }
    })

    // Act
    await launchMC()

    // Assert
    expect(m.clients[0].opts).toBeUndefined()
    expect(m.notifications[0]).toMatchObject({
      message: 'notifications.network_unreachable',
      params: { host: 'edge.forgecdn.net' }
    })
  })

  it('launches with a visible warning when the verified pack cache was used', async () => {
    // Arrange
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 1 }
    m.syncPack.mockResolvedValue({
      source: 'cache',
      failures: [],
      network: { kind: 'unreachable', host: 'test.arffornia.com' }
    })

    // Act
    await launchMC()

    // Assert
    expect(m.clients[0].opts).toBeDefined()
    expect(m.notifications).toEqual([
      expect.objectContaining({
        message: 'notifications.mod_list_cached',
        params: { host: 'test.arffornia.com' }
      })
    ])
  })

  it('tells the player which added mods were removed, until the message is closed', async () => {
    // Arrange
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 1 }
    m.syncPack.mockImplementation(async ({ onPlayerModsRemoved }) => {
      onPlayerModsRemoved(['a.jar', 'b.jar'])
      return { source: 'online', failures: [], network: null }
    })

    // Act
    await launchMC()

    // Assert
    expect(m.notifications).toEqual([
      {
        message: 'notifications.player_mods_removed',
        type: 'msg',
        params: { files: 'a.jar, b.jar' },
        options: { sticky: true }
      }
    ])
  })

  it('never puts an errno in a notification', async () => {
    // Arrange
    m.launchMSAuth.mockResolvedValue(auth)
    m.syncPack.mockRejectedValue(
      Object.assign(new Error('connect ECONNREFUSED 1.2.3.4:443'), { code: 'ECONNREFUSED' })
    )

    // Act
    await launchMC()

    // Assert
    expect(JSON.stringify(m.notifications)).not.toMatch(/E[A-Z]{4,}|getaddrinfo/)
  })
})

describe('crash reports', () => {
  const crashEvents = () => m.sent.filter((s) => s.channel === 'crashDetected').map((s) => s.data)

  async function launchedGame() {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 42 }
    await launchMC()
    return m.clients[0]
  }

  it('offers to send a report when the game exits with a non-zero code', async () => {
    // Arrange
    const game = await launchedGame()

    // Act
    game.emit('close', 1)

    // Assert
    expect(crashEvents()).toEqual([{ exitCode: 1, hasCrashReport: false }])
  })

  it('offers nothing when the game exits normally', async () => {
    // Arrange
    const game = await launchedGame()

    // Act
    game.emit('close', 0)

    // Assert
    expect(crashEvents()).toEqual([])
  })

  describe('when the PC runs out of memory', () => {
    const memoryMessages = () => m.notifications.filter((n) => n.message.includes('for_memory'))

    it('says what happened and what to try when the system killed the game', async () => {
      const game = await launchedGame()
      m.launchResult.signalCode = 'SIGKILL'

      game.emit('close', null)

      expect(memoryMessages()).toEqual([
        {
          message: 'notifications.game_stopped_for_memory',
          type: 'error',
          params: { amount: 6 },
          options: {}
        }
      ])
    })

    it('does not suggest less memory than the game needs', async () => {
      m.allocatedRam = '4'
      const game = await launchedGame()
      m.launchResult.signalCode = 'SIGKILL'

      game.emit('close', null)

      expect(memoryMessages()).toMatchObject([
        { message: 'notifications.game_stopped_for_memory_low' }
      ])
    })

    it('says so on Windows, where Java stops by itself with a message', async () => {
      const game = await launchedGame()
      game.emit(
        'data',
        '# There is insufficient memory for the Java Runtime Environment to continue.'
      )

      game.emit('close', 1)

      expect(memoryMessages()).toHaveLength(1)
    })

    it('stays silent when the session ends the game with SIGTERM', async () => {
      const game = await launchedGame()
      m.launchResult.signalCode = 'SIGTERM'

      game.emit('close', null)

      expect(m.notifications).toEqual([])
    })
  })

  it('offers nothing when Java could not start (close before the game spawned)', async () => {
    // Arrange
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = null

    // Act
    await launchMC()
    m.clients[0].emit('close', 1)

    // Assert
    expect(crashEvents()).toEqual([])
  })

  it('sends the report to the website of the environment with the player comment', async () => {
    // Arrange
    const fetchMock = vi.fn(async (url) =>
      url.endsWith('auth/token/ms')
        ? { ok: true, status: 200, json: async () => ({ token: '1|site' }) }
        : { ok: true, status: 201, json: async () => ({ id: 3 }) }
    )
    vi.stubGlobal('fetch', fetchMock)
    const { submitPendingCrash } = await import('../../src/main/minecraftManager')
    const { launcherSettings } = await import('../../src/main/launcherSettings')
    const game = await launchedGame()
    game.emit('close', 1)

    // Act
    const sent = await submitPendingCrash('  quest book  ')

    // Assert
    expect(sent).toBe(true)
    const [url, init] = fetchMock.mock.calls[1]
    expect(url).toBe(new URL('crash-reports', launcherSettings.ENVIRONMENT.api).href)
    expect(JSON.parse(init.body)).toMatchObject({
      environment: launcherSettings.ENVIRONMENT.id,
      exit_code: 1,
      comment: 'quest book'
    })
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      access_token: auth.access_token
    })
    expect(m.notifications.at(-1)).toMatchObject({ message: 'notifications.crash_report_sent' })
    vi.unstubAllGlobals()
  })

  it('tells the player when the report could not be sent', async () => {
    // Arrange
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 401, json: async () => ({}) }))
    )
    const { submitPendingCrash } = await import('../../src/main/minecraftManager')
    const game = await launchedGame()
    game.emit('close', 1)

    // Act
    const sent = await submitPendingCrash('')

    // Assert
    expect(sent).toBe(false)
    expect(m.notifications.at(-1)).toMatchObject({
      message: 'notifications.crash_report_failed',
      type: 'error'
    })
    vi.unstubAllGlobals()
  })

  it('sends nothing when there is no pending crash', async () => {
    const { submitPendingCrash } = await import('../../src/main/minecraftManager')

    expect(await submitPendingCrash('x')).toBe(false)
  })
})

describe('crash report freshness', () => {
  const okFetch = () =>
    vi.fn(async (url) =>
      url.endsWith('auth/token/ms')
        ? { ok: true, status: 200, json: async () => ({ token: '1|site' }) }
        : { ok: true, status: 201, json: async () => ({ id: 4 }) }
    )

  async function crashWith(authorization) {
    m.launchMSAuth.mockResolvedValue(authorization)
    m.launchResult = { pid: 42 }
    await launchMC()
    m.clients[0].emit('close', 1)
  }

  const exchangedToken = (fetchMock) =>
    JSON.parse(fetchMock.mock.calls.find(([url]) => url.endsWith('auth/token/ms'))[1].body)
      .access_token
  const sentReport = (fetchMock) =>
    JSON.parse(fetchMock.mock.calls.find(([url]) => url.endsWith('crash-reports'))[1].body)

  afterEach(() => vi.unstubAllGlobals())

  it('refreshes an expired Minecraft token before the website exchange', async () => {
    // Arrange
    const fetchMock = okFetch()
    vi.stubGlobal('fetch', fetchMock)
    const { submitPendingCrash } = await import('../../src/main/minecraftManager')
    await crashWith({ ...auth, meta: { ...auth.meta, exp: Date.now() - 60_000 } })
    m.launchMSAuth.mockClear().mockResolvedValue({ ...auth, access_token: 'fresh-token-456' })

    // Act
    await submitPendingCrash('')

    // Assert
    expect(m.launchMSAuth).toHaveBeenCalledWith(false)
    expect(exchangedToken(fetchMock)).toBe('fresh-token-456')
  })

  it('refreshes a token that expires within minutes', async () => {
    // Arrange
    const fetchMock = okFetch()
    vi.stubGlobal('fetch', fetchMock)
    const { submitPendingCrash } = await import('../../src/main/minecraftManager')
    await crashWith({ ...auth, meta: { ...auth.meta, exp: Date.now() + 60_000 } })
    m.launchMSAuth.mockClear().mockResolvedValue({ ...auth, access_token: 'fresh-token-456' })

    // Act
    await submitPendingCrash('')

    // Assert
    expect(exchangedToken(fetchMock)).toBe('fresh-token-456')
  })

  it('keeps a token that is still valid for hours', async () => {
    // Arrange
    const fetchMock = okFetch()
    vi.stubGlobal('fetch', fetchMock)
    const { submitPendingCrash } = await import('../../src/main/minecraftManager')
    await crashWith({ ...auth, meta: { ...auth.meta, exp: Date.now() + 5 * 3_600_000 } })
    m.launchMSAuth.mockClear()

    // Act
    await submitPendingCrash('')

    // Assert
    expect([m.launchMSAuth.mock.calls.length, exchangedToken(fetchMock)]).toEqual([
      0,
      auth.access_token
    ])
  })

  it('falls back to the launch token when the refresh fails', async () => {
    // Arrange
    const fetchMock = okFetch()
    vi.stubGlobal('fetch', fetchMock)
    const { submitPendingCrash } = await import('../../src/main/minecraftManager')
    await crashWith({ ...auth, meta: { ...auth.meta, exp: Date.now() - 60_000 } })
    m.launchMSAuth.mockClear().mockResolvedValue(null)

    // Act
    await submitPendingCrash('')

    // Assert
    expect(exchangedToken(fetchMock)).toBe(auth.access_token)
  })

  it('sends the version compiled into the build', async () => {
    // Arrange
    vi.stubGlobal('__ARFFORNIA_VERSION__', '0.1.16-beta.42')
    const fetchMock = okFetch()
    vi.stubGlobal('fetch', fetchMock)
    const { submitPendingCrash } = await import('../../src/main/minecraftManager')
    await crashWith(auth)

    // Act
    await submitPendingCrash('')

    // Assert
    expect(sentReport(fetchMock).launcher_version).toBe('0.1.16-beta.42')
  })

  it('sends the packaged app version when the build has no version constant', async () => {
    // Arrange
    const fetchMock = okFetch()
    vi.stubGlobal('fetch', fetchMock)
    const { submitPendingCrash } = await import('../../src/main/minecraftManager')
    await crashWith(auth)

    // Act
    await submitPendingCrash('')

    // Assert
    expect(sentReport(fetchMock).launcher_version).toBe('5.2.3')
  })
})

describe('launchMC while the server is closed', () => {
  beforeEach(() => {
    m.launchMSAuth.mockResolvedValue(auth)
    m.launchResult = { pid: 1 }
  })

  it('installs everything without starting the game when only asked to install', async () => {
    await launchMC({ installOnly: true })

    expect(m.syncPack).toHaveBeenCalledTimes(1)
    expect(m.clients).toHaveLength(1)
    expect(m.gamesStarted).toBe(0)
    expect(m.openLaunchSplash).not.toHaveBeenCalled()
    expect(m.notifications).toEqual([])
  })

  it('does not start the game when the server opened during an install', async () => {
    m.isServerClosed.mockResolvedValue(false)

    await launchMC({ installOnly: true })

    expect(m.gamesStarted).toBe(0)
  })

  it('tells the launcher that it is installing, then that it is over', async () => {
    await launchMC({ installOnly: true })

    expect(gameStates()).toEqual([
      { isRunning: true, isStarting: true, isInstalling: true },
      { isRunning: false, isStarting: false, isInstalling: false }
    ])
  })

  it('does not start the game, and says why, when the server closed during the download', async () => {
    m.isServerClosed.mockResolvedValue(true)

    await launchMC()

    expect(m.gamesStarted).toBe(0)
    expect(m.openLaunchSplash).not.toHaveBeenCalled()
    expect(m.notifications.map((n) => n.message)).toEqual([
      'notifications.server_closed_before_start'
    ])
    expect(runningStates()).toEqual([true, false])
  })

  it('asks for the server state once everything is downloaded, not before', async () => {
    m.syncPack.mockImplementation(async () => {
      expect(m.isServerClosed).not.toHaveBeenCalled()
      return { source: 'online', failures: [], network: null }
    })

    await launchMC()

    expect(m.isServerClosed).toHaveBeenCalledTimes(1)
    expect(m.gamesStarted).toBe(1)
  })

  it('offers to try the install again, not to start the game, when a download fails', async () => {
    m.syncPack.mockResolvedValue({
      source: 'online',
      failures: [{ stage: 'download', name: 'a.jar', error: 'hash mismatch' }],
      network: null
    })

    await launchMC({ installOnly: true })

    expect(m.notifications[0].options).toEqual({ action: 'retry_install' })
  })

  it('offers to try the install again when the network is lost', async () => {
    m.downloadNeoforge.mockRejectedValueOnce(
      Object.assign(new Error('getaddrinfo ENOTFOUND maven.neoforged.net'), {
        code: 'ENOTFOUND',
        hostname: 'maven.neoforged.net'
      })
    )

    await launchMC({ installOnly: true })

    expect(m.notifications[0].message).toBe('notifications.network_unreachable')
    expect(m.notifications[0].options).toEqual({ action: 'retry_install' })
  })
})
