import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { SCENES } from '../js/scenes'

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
  const sceneIndex = ref(0)
  const slideshow = ref(true)
  const fullscreen = ref(false)
  // Bumped on every scene change, so the slideshow progress bar restarts.
  const slideTick = ref(0)
  const slideRunning = computed(() => slideshow.value && !gameRunning.value)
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
    slideshow.value = on
    restartSlideshow()
  }

  function setTheme(value) {
    if (!THEMES.includes(value)) return
    themePref.value = value
    window.api.saverSave('theme', value)
  }

  async function loadTheme() {
    try {
      const saved = await window.api.saverLoad('theme')
      if (THEMES.includes(saved)) themePref.value = saved
    } catch (error) {
      window.api.logger('error', `Failed to read the theme: ${error}`)
    }
  }

  function setGameRunning(running) {
    gameRunning.value = !!running
    restartSlideshow()
  }

  let unsubscribe = null
  async function watchGameState() {
    unsubscribe?.()
    unsubscribe = window.api.onGameRunningState((data) => setGameRunning(data?.isRunning))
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
  }

  return {
    themePref,
    systemLight,
    theme,
    gameRunning,
    sceneIndex,
    slideshow,
    fullscreen,
    slideTick,
    slideRunning,
    showScene,
    nextScene,
    prevScene,
    setSlideshow,
    setTheme,
    loadTheme,
    setGameRunning,
    restartSlideshow,
    watchGameState,
    stop
  }
})
