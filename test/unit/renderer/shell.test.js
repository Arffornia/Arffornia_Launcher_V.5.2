// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const http = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('axios', () => ({
  default: {
    create: () => ({ get: http.get, interceptors: { request: { use: () => {} } } }),
    get: http.get
  }
}))
vi.mock('../../../src/renderer/src/js/scenes', () => ({
  SCENES: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
  sceneMedia: () => ({ image: '', video: null })
}))

const { useShellStore, SLIDE_INTERVAL_MS } =
  await import('../../../src/renderer/src/stores/shellStore')
const { useNotificationStore } = await import('../../../src/renderer/src/stores/notificationStore')
const { readServerStatus, useServerStore } =
  await import('../../../src/renderer/src/stores/serverStore')
const { usePodiumStore } = await import('../../../src/renderer/src/stores/podiumStore')
const { fetchLatestNews } = await import('../../../src/renderer/src/js/arfforniaApi')
const { skinUrl, skinTraits } = await import('../../../src/renderer/src/js/mcSkin')
const { cssImageUrl, formatShortDate } = await import('../../../src/renderer/src/js/format')

let gameListener
beforeEach(() => {
  setActivePinia(createPinia())
  http.get.mockReset()
  gameListener = null
  globalThis.window.api = {
    logger: vi.fn(),
    saverSave: vi.fn(),
    saverLoad: vi.fn(async () => null),
    getIsGameRunning: vi.fn(async () => false),
    onGameRunningState: vi.fn((cb) => {
      gameListener = cb
      return () => {}
    })
  }
})
afterEach(() => vi.useRealTimers())

describe('shell game state', () => {
  it('tells a launch on its way from a game that runs', async () => {
    const shell = useShellStore()
    await shell.watchGameState()

    gameListener({ isRunning: true, isStarting: true })
    expect(shell.gameStarting).toBe(true)

    gameListener({ isRunning: true, isStarting: false })
    expect(shell.gameStarting).toBe(false)
    expect(shell.gameRunning).toBe(true)
  })

  it('hides the errors of the previous launch and sign-in when a new one begins', async () => {
    const shell = useShellStore()
    const store = useNotificationStore()
    await shell.watchGameState()
    store.addNotification('notifications.launch_failed', 'error', {}, { action: 'retry_launch' })
    store.addNotification('notifications.network_unreachable', 'error', { host: 'login.live.com' })
    store.addNotification('notifications.shader_failed', 'error')

    gameListener({ isRunning: true, isStarting: true })

    expect(store.toasts.map((n) => n.messageKey)).toEqual(['notifications.shader_failed'])
  })
})

describe('shell slideshow', () => {
  it('moves to the next scene after the interval', () => {
    vi.useFakeTimers()
    const shell = useShellStore()

    shell.restartSlideshow()
    vi.advanceTimersByTime(SLIDE_INTERVAL_MS)

    expect(shell.sceneIndex).toBe(1)
  })

  it('wraps around in both directions', () => {
    const shell = useShellStore()

    shell.prevScene()

    expect(shell.sceneIndex).toBe(2)
  })

  it('stops while the game runs', async () => {
    vi.useFakeTimers()
    const shell = useShellStore()
    await shell.watchGameState()

    gameListener({ isRunning: true })
    vi.advanceTimersByTime(SLIDE_INTERVAL_MS * 3)

    expect(shell.sceneIndex).toBe(0)
  })

  it('stays still when the player pauses it', () => {
    vi.useFakeTimers()
    const shell = useShellStore()

    shell.setSlideshow(false)
    vi.advanceTimersByTime(SLIDE_INTERVAL_MS * 2)

    expect(shell.sceneIndex).toBe(0)
  })
})

describe('shell preferences', () => {
  it('turns animations off: saved, and the slideshow stops', () => {
    vi.useFakeTimers()
    const shell = useShellStore()

    shell.setAnimations(false)
    vi.advanceTimersByTime(SLIDE_INTERVAL_MS * 2)

    expect(window.api.saverSave).toHaveBeenCalledWith('animations', 'off')
    expect(shell.sceneIndex).toBe(0)
    expect(shell.motionPaused).toBe(true)
  })

  it('saves the slideshow choice', () => {
    useShellStore().setSlideshow(false)

    expect(window.api.saverSave).toHaveBeenCalledWith('slideshow', 'off')
  })

  it('saves the background the player picks by its id', () => {
    const shell = useShellStore()

    shell.pickScene(2)

    expect(window.api.saverSave).toHaveBeenCalledWith('scene', 'c')
  })

  it('starts with the saved animations, slideshow and background', async () => {
    const saved = { animations: 'off', slideshow: 'off', scene: 'b' }
    window.api.saverLoad.mockImplementation(async (key) => saved[key] ?? '')
    const shell = useShellStore()

    await shell.loadPreferences()

    expect([shell.animations, shell.slideshow, shell.sceneIndex]).toEqual([false, false, 1])
  })

  it('keeps the defaults when nothing is saved', async () => {
    window.api.saverLoad.mockResolvedValue('')
    const shell = useShellStore()

    await shell.loadPreferences()

    expect([shell.animations, shell.slideshow, shell.sceneIndex]).toEqual([true, true, 0])
  })
})

describe('shell theme', () => {
  it('defaults to dark', () => {
    expect(useShellStore().theme).toBe('dark')
  })

  it('follows the system colour scheme when set to system', () => {
    const shell = useShellStore()

    shell.setTheme('system')
    shell.systemLight = true

    expect(shell.theme).toBe('light')
  })

  it('saves the choice in the launcher settings', () => {
    useShellStore().setTheme('light')

    expect(window.api.saverSave).toHaveBeenCalledWith('theme', 'light')
  })

  it('starts with the saved choice', async () => {
    window.api.saverLoad.mockImplementation(async (key) => (key === 'theme' ? 'system' : ''))
    const shell = useShellStore()

    await shell.loadPreferences()

    expect(shell.themePref).toBe('system')
  })

  it('ignores unknown themes', () => {
    const shell = useShellStore()

    shell.setTheme('neon')

    expect(shell.themePref).toBe('dark')
  })
})

describe('server status', () => {
  it('reads the online players from the mcstatus sample', () => {
    const status = readServerStatus({
      online: true,
      players: { online: 2, max: 100, list: [{ uuid: 'u1', name_clean: 'Kaelis' }, { bad: 1 }] }
    })

    expect(status).toEqual({
      state: 'open',
      online: 2,
      max: 100,
      players: [{ name: 'Kaelis', uuid: 'u1' }]
    })
  })

  it('is closed when the server answers offline', () => {
    expect(readServerStatus({ online: false }).state).toBe('closed')
  })

  it('is unknown when the status service cannot be reached, so play stays usable', async () => {
    http.get.mockRejectedValue(new Error('down'))
    const server = useServerStore()

    await server.refresh()

    expect(server.state).toBe('unknown')
  })
})

describe('home data', () => {
  it('keeps only news items with a title and a link', async () => {
    http.get.mockResolvedValue({
      data: [
        { id: 1, title: 'Hi', url: 'https://arffornia.com/news/1' },
        { id: 2, title: '' }
      ]
    })

    const news = await fetchLatestNews(3)

    expect(news.map((n) => n.id)).toEqual([1])
  })

  it('asks the sized news route, not the title-screen one', async () => {
    http.get.mockResolvedValue({ data: [] })

    await fetchLatestNews(3)

    expect(http.get.mock.calls[0][0]).toMatch(/news\/latest\/3$/)
  })

  it('reports a news failure to the caller', async () => {
    http.get.mockRejectedValue(new Error('404'))

    await expect(fetchLatestNews(3)).rejects.toThrow()
  })

  it('empties the podium when the ranking cannot load', async () => {
    http.get.mockRejectedValue(new Error('down'))
    const podium = usePodiumStore()

    await podium.fetchData()

    expect(podium.bestPlayers).toEqual([])
  })
})

describe('format helpers', () => {
  it('builds skin URLs by UUID when there is one', () => {
    expect(skinUrl('B0ACE5BF-FF18-3117-BCDF-97B6E1BBED19', 'x')).toBe(
      'https://minotar.net/skin/b0ace5bfff183117bcdf97b6e1bbed19'
    )
  })

  it('falls back to the name for skins without a UUID', () => {
    expect(skinUrl(null, 'Kaelis')).toBe('https://minotar.net/skin/Kaelis')
  })

  it('recognises legacy 64x32 skins', () => {
    expect(skinTraits(64, 32, () => 255).legacy).toBe(true)
  })

  it('refuses non-https image URLs in CSS', () => {
    expect(cssImageUrl('javascript:alert(1)')).toBeNull()
  })

  it('escapes quotes in image URLs used in CSS', () => {
    expect(cssImageUrl('https://arffornia.com/a".png')).not.toMatch(/a"\.png/)
  })

  it('returns an empty date for a missing value', () => {
    expect(formatShortDate(null, 'fr')).toBe('')
  })
})
