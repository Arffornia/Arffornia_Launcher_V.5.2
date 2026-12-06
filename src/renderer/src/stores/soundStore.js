import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { createUiSound, DEFAULT_VOLUME, UI_SOUNDS } from '../js/uiSound'
import { fromFlag, toFlag } from '../../../shared/defaults'
import { useShellStore } from './shellStore'

const files = import.meta.glob('../assets/sounds/*.ogg', {
  eager: true,
  query: '?no-inline',
  import: 'default'
})
export const SOUND_URLS = Object.fromEntries(
  UI_SOUNDS.map((name) => [name, files[`../assets/sounds/${name}.ogg`]])
)

/** Interface sounds: on by default at a low volume, silent while the game runs. */
export const useSoundStore = defineStore('sound', () => {
  const enabled = ref(true)
  const volume = ref(DEFAULT_VOLUME)
  let service = null

  function start(factory = createUiSound) {
    service = factory({
      urls: SOUND_URLS,
      onError: (message) => window.api.logger('warn', message)
    })
    service.setEnabled(enabled.value)
    service.setVolume(volume.value)
    const shell = useShellStore()
    service.setSuppressed(shell.gameRunning)
    watch(
      () => shell.gameRunning,
      (running, wasRunning) => {
        if (running && !wasRunning) service.play('success')
        service.setSuppressed(running)
      }
    )
    return service.load()
  }

  const play = (name) => service?.play(name) ?? false

  async function load(key) {
    try {
      return await window.api.saverLoad(key)
    } catch (error) {
      window.api.logger('error', `Failed to read ${key}: ${error}`)
      return ''
    }
  }

  function save(key, value) {
    return Promise.resolve(window.api.saverSave(key, value)).catch((error) => {
      window.api.logger('error', `Failed to save ${key}: ${error}`)
      throw error
    })
  }

  async function loadPreferences() {
    const [on, level] = await Promise.all([load('uiSounds'), load('uiSoundVolume')])
    enabled.value = fromFlag(on, true)
    const saved = Number(level)
    volume.value = level !== '' && saved >= 0 && saved <= 100 ? Math.round(saved) : DEFAULT_VOLUME
    service?.setEnabled(enabled.value)
    service?.setVolume(volume.value)
  }

  function setEnabled(on) {
    enabled.value = !!on
    service?.setEnabled(enabled.value)
    return save('uiSounds', toFlag(enabled.value))
  }

  function setVolume(value) {
    volume.value = Math.min(100, Math.max(0, Math.round(Number(value) || 0)))
    service?.setVolume(volume.value)
    return save('uiSoundVolume', String(volume.value))
  }

  return { enabled, volume, start, play, loadPreferences, setEnabled, setVolume }
})
