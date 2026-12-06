// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { useSoundStore, SOUND_URLS } from '../../../src/renderer/src/stores/soundStore'
import { useShellStore } from '../../../src/renderer/src/stores/shellStore'
import { DEFAULT_VOLUME, UI_SOUNDS } from '../../../src/renderer/src/js/uiSound'

let api
let service

const fakeService = () => {
  service = {
    load: vi.fn(async () => {}),
    play: vi.fn(() => true),
    setEnabled: vi.fn(),
    setVolume: vi.fn(),
    setSuppressed: vi.fn()
  }
  return service
}

beforeEach(() => {
  setActivePinia(createPinia())
  api = { logger: vi.fn(), saverLoad: vi.fn(async () => ''), saverSave: vi.fn(async () => {}) }
  globalThis.window.api = api
})

describe('sound settings', () => {
  it('are on at a low volume when never set', async () => {
    const store = useSoundStore()

    await store.loadPreferences()

    expect([store.enabled, store.volume]).toEqual([true, DEFAULT_VOLUME])
  })

  it('read back what the player saved', async () => {
    api.saverLoad.mockImplementation(async (key) => ({ uiSounds: 'off', uiSoundVolume: '75' })[key])
    const store = useSoundStore()

    await store.loadPreferences()

    expect([store.enabled, store.volume]).toEqual([false, 75])
  })

  it('fall back to the default volume for a broken saved value', async () => {
    api.saverLoad.mockImplementation(async (key) => (key === 'uiSoundVolume' ? 'loud' : ''))
    const store = useSoundStore()

    await store.loadPreferences()

    expect(store.volume).toBe(DEFAULT_VOLUME)
  })

  it('save the switch as on/off', async () => {
    const store = useSoundStore()

    await store.setEnabled(false)

    expect(api.saverSave).toHaveBeenCalledWith('uiSounds', 'off')
  })

  it('save the volume clamped to 0-100', async () => {
    const store = useSoundStore()

    await store.setVolume(140)

    expect(api.saverSave).toHaveBeenCalledWith('uiSoundVolume', '100')
  })

  it('pass changes to the running sound service', async () => {
    const store = useSoundStore()
    await store.start(fakeService)

    await store.setVolume(20)

    expect(service.setVolume).toHaveBeenLastCalledWith(20)
  })
})

describe('sounds and the game', () => {
  it('play the success sound when the game starts, then go silent', async () => {
    const store = useSoundStore()
    const shell = useShellStore()
    await store.start(fakeService)

    shell.setGameRunning(true)
    await nextTick()

    expect(service.play).toHaveBeenCalledWith('success')
    expect(service.setSuppressed).toHaveBeenLastCalledWith(true)
  })

  it('come back when the game exits', async () => {
    const store = useSoundStore()
    const shell = useShellStore()
    await store.start(fakeService)
    shell.setGameRunning(true)
    await nextTick()

    shell.setGameRunning(false)
    await nextTick()

    expect(service.setSuppressed).toHaveBeenLastCalledWith(false)
  })
})

describe('sound files', () => {
  it('exist for every interface sound', () => {
    expect(UI_SOUNDS.filter((name) => !SOUND_URLS[name])).toEqual([])
  })
})
