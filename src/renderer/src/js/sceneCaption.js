import { computed, onScopeDispose, ref, watch } from 'vue'

export const CAPTION_FRESH_MS = 6000
export const CAPTION_SWAP_MS = 250

/**
 * Open/collapsed state of the background caption: fully open for `freshMs` after each scene
 * change (and at start), then a small chip until the player hovers it, focuses it or pins it.
 * @param {() => number} sceneIndex
 * @param {{ freshMs?: number, swapMs?: number, instant?: () => boolean }} [options]
 *   instant: the swap happens at once (animations off or reduced motion).
 */
export function useSceneCaption(
  sceneIndex,
  { freshMs = CAPTION_FRESH_MS, swapMs = CAPTION_SWAP_MS, instant = () => false } = {}
) {
  const shown = ref(sceneIndex())
  const swapping = ref(false)
  const fresh = ref(true)
  const hovered = ref(false)
  const focused = ref(false)
  const pinned = ref(false)
  const open = computed(() => fresh.value || pinned.value || hovered.value || focused.value)
  let swapTimer = null
  let freshTimer = null

  function freshen() {
    fresh.value = true
    clearTimeout(freshTimer)
    freshTimer = setTimeout(() => (fresh.value = false), freshMs)
  }

  function show(index) {
    shown.value = index
    swapping.value = false
    freshen()
  }

  watch(sceneIndex, (index) => {
    clearTimeout(swapTimer)
    if (instant()) return show(index)
    swapping.value = true
    swapTimer = setTimeout(() => show(index), swapMs)
  })

  freshen()
  onScopeDispose(() => {
    clearTimeout(swapTimer)
    clearTimeout(freshTimer)
  })

  return {
    shown,
    swapping,
    open,
    pinned,
    setHovered: (on) => (hovered.value = on),
    setFocused: (on) => (focused.value = on),
    togglePinned: () => (pinned.value = !pinned.value)
  }
}
