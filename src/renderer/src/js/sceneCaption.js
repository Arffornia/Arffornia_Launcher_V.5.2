import { computed, onScopeDispose, ref, watch } from 'vue'

export const CAPTION_FIRST_MS = 4000
export const CAPTION_DELAY_MS = 1800
export const CAPTION_FRESH_MS = 6000
export const CAPTION_SWAP_MS = 250

/**
 * State of the background caption. It leaves the scene alone at first: it comes in `firstMs` after
 * the start and `delayMs` after a scene change, stays open for `freshMs`, then shrinks to a chip
 * until the player hovers it, focuses it or pins it.
 * @param {() => number} sceneIndex
 * @param {{ firstMs?: number, delayMs?: number, freshMs?: number, swapMs?: number, instant?: () => boolean }} [options]
 *   instant: a scene change swaps the text at once (animations off or reduced motion).
 */
export function useSceneCaption(
  sceneIndex,
  {
    firstMs = CAPTION_FIRST_MS,
    delayMs = CAPTION_DELAY_MS,
    freshMs = CAPTION_FRESH_MS,
    swapMs = CAPTION_SWAP_MS,
    instant = () => false
  } = {}
) {
  const shown = ref(sceneIndex())
  const visible = ref(false)
  const fresh = ref(false)
  const hovered = ref(false)
  const focused = ref(false)
  const pinned = ref(false)
  const open = computed(() => fresh.value || pinned.value || hovered.value || focused.value)
  let hasEntered = false
  let swapTimer = null
  let enterTimer = null
  let freshTimer = null

  function enter() {
    hasEntered = true
    visible.value = true
    fresh.value = true
    clearTimeout(freshTimer)
    freshTimer = setTimeout(() => (fresh.value = false), freshMs)
  }

  watch(sceneIndex, (index) => {
    // Someone reading it gets the next text right after the swap.
    const isRead = pinned.value || hovered.value || focused.value
    // The saved background is applied just after the start: it must not hurry the first caption.
    if (!hasEntered && !isRead) {
      shown.value = index
      return
    }
    clearTimeout(swapTimer)
    clearTimeout(enterTimer)
    if (instant()) {
      shown.value = index
      return enter()
    }
    visible.value = false
    swapTimer = setTimeout(() => (shown.value = index), swapMs)
    enterTimer = setTimeout(enter, isRead ? swapMs : delayMs)
  })

  enterTimer = setTimeout(enter, firstMs)
  onScopeDispose(() => {
    clearTimeout(swapTimer)
    clearTimeout(enterTimer)
    clearTimeout(freshTimer)
  })

  return {
    shown,
    visible,
    open,
    pinned,
    setHovered: (on) => (hovered.value = on),
    setFocused: (on) => (focused.value = on),
    togglePinned: () => (pinned.value = !pinned.value)
  }
}
