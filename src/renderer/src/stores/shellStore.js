import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { SCENES } from '../js/scenes'
import { useNotificationStore } from './notificationStore'
import { fromFlag, toFlag } from '../../../shared/defaults'
import { DEFAULT_INTERFACE_SIZE } from '../../../shared/interfaceSize'

export const SLIDE_INTERVAL_MS = 8000
export const THEMES = ['dark', 'light', 'system']

/** Window-wide state of the launcher shell: theme, background scenes, fullscreen, game state. */
export const useShellStore = defineStore('shell', () => {
  const themePref = ref('dark')
  const systemLight = ref(false)
  const theme = computed(() =>
    themePref.value === 'system' ? (systemLight.value ? 'light' : 'dark') : themePref.value
  )

  const gameRunning = ref(false)
  /** The launch is on its way (install, sync), the game window is not there yet. */
  const gameStarting = ref(false)
  /** Same, but the game will not start at the end. */
  const gameInstalling = ref(false)
  const animations = ref(true)
  /** Percent; the main process applies it, on top of the scale it takes from the window. */
  const interfaceSize = ref(DEFAULT_INTERFACE_SIZE)
  const sceneIndex = ref(0)
  const slideshow = ref(true)
  const fullscreen = ref(false)
  // Bumped on every scene change, so the slideshow progress bar restarts.
  const slideTick = ref(0)
  // Videos, slideshow and Ken Burns stop while the game runs or when the player turned animations off.
  const motionPaused = computed(() => gameRunning.value || !animations.value)
  const slideRunning = computed(() => slideshow.value && !motionPaused.value)
  let timer = null

  function restartSlideshow() {
    clearTimeout(timer)
    timer = null
    slideTick.value++
    if (slideRunning.value) timer = setTimeout(nextScene, SLIDE_INTERVAL_MS)
  }

  function showScene(index) {
    sceneIndex.value = (index + SCENES.length) % SCENES.length
    restartSlideshow()
  }
  const nextScene = () => showScene(sceneIndex.value + 1)
  const prevScene = () => showScene(sceneIndex.value - 1)

  function setSlideshow(on) {
    slideshow.value = !!on
    restartSlideshow()
    return save('slideshow', toFlag(slideshow.value))
  }

  function setAnimations(on) {
    animations.value = !!on
    restartSlideshow()
    return save('animations', toFlag(animations.value))
  }

  /** The player picked a background: it becomes the one the launcher opens with. */
  function pickScene(index) {
    showScene(index)
    return save('scene', SCENES[sceneIndex.value].id)
  }

  function save(key, value) {
    return Promise.resolve(window.api.saverSave(key, value)).catch((error) => {
      window.api.logger('error', `Failed to save ${key}: ${error}`)
      throw error
    })
  }

  function setTheme(value) {
    if (!THEMES.includes(value)) return Promise.resolve()
    themePref.value = value
    return save('theme', value)
  }

  async function load(key) {
    try {
      return await window.api.saverLoad(key)
    } catch (error) {
      window.api.logger('error', `Failed to read ${key}: ${error}`)
      return ''
    }
  }

  /** Theme, animations, slideshow and background saved by the player; '' means never set. */
  async function loadPreferences() {
    const [theme, anim, slides, scene] = await Promise.all(
      ['theme', 'animations', 'slideshow', 'scene'].map(load)
    )
    if (THEMES.includes(theme)) themePref.value = theme
    animations.value = fromFlag(anim, true)
    slideshow.value = fromFlag(slides, true)
    const savedScene = SCENES.findIndex((s) => s.id === scene)
    if (savedScene >= 0) sceneIndex.value = savedScene
    restartSlideshow()
  }

  function setGameRunning(running, starting = false, installing = false) {
    if (running && !gameRunning.value) useNotificationStore().hideLaunchErrors()
    gameRunning.value = !!running
    gameStarting.value = !!running && !!starting
    gameInstalling.value = gameStarting.value && !!installing
    restartSlideshow()
  }

  async function setInterfaceSize(size) {
    interfaceSize.value = await window.api.setInterfaceSize(size)
  }

  let stopInterfaceSize = null
  async function watchInterfaceSize() {
    stopInterfaceSize?.()
    stopInterfaceSize = window.api.onInterfaceSize((size) => (interfaceSize.value = size))
    try {
      interfaceSize.value = await window.api.getInterfaceSize()
    } catch (error) {
      window.api.logger('error', `Failed to read the interface size: ${error}`)
    }
  }

  let unsubscribe = null
  async function watchGameState() {
    unsubscribe?.()
    unsubscribe = window.api.onGameRunningState((data) =>
      setGameRunning(data?.isRunning, data?.isStarting, data?.isInstalling)
    )
    try {
      setGameRunning(await window.api.getIsGameRunning())
    } catch (error) {
      window.api.logger('error', `Failed to read the game state: ${error}`)
    }
  }

  function stop() {
    clearTimeout(timer)
    unsubscribe?.()
    unsubscribe = null
    stopInterfaceSize?.()
    stopInterfaceSize = null
  }

  return {
    themePref,
    systemLight,
    theme,
    gameRunning,
    gameStarting,
    gameInstalling,
    animations,
    interfaceSize,
    setInterfaceSize,
    watchInterfaceSize,
    motionPaused,
    sceneIndex,
    slideshow,
    fullscreen,
    slideTick,
    slideRunning,
    showScene,
    nextScene,
    prevScene,
    setSlideshow,
    setAnimations,
    pickScene,
    setTheme,
    loadPreferences,
    setGameRunning,
    restartSlideshow,
    watchGameState,
    stop
  }
})
