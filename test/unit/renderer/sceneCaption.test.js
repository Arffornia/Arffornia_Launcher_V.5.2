import { effectScope, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CAPTION_DELAY_MS,
  CAPTION_FIRST_MS,
  CAPTION_FRESH_MS,
  CAPTION_SWAP_MS,
  useSceneCaption
} from '../../../src/renderer/src/js/sceneCaption'

let scope
let scene
let instant

function start() {
  scope = effectScope()
  return scope.run(() => useSceneCaption(() => scene.value, { instant: () => instant }))
}

async function changeScene(index) {
  scene.value = index
  await nextTick()
}

beforeEach(() => {
  vi.useFakeTimers()
  scene = ref(0)
  instant = false
})
afterEach(() => {
  scope?.stop()
  vi.useRealTimers()
})

describe('background caption', () => {
  it('stays away at start, so that the scene is seen first', () => {
    const caption = start()

    vi.advanceTimersByTime(CAPTION_FIRST_MS - 1)
    expect(caption.visible.value).toBe(false)
    vi.advanceTimersByTime(1)

    expect(caption.visible.value).toBe(true)
    expect(caption.open.value).toBe(true)
  })

  it('keeps its first delay when the saved background replaces the first scene', async () => {
    const caption = start()

    await changeScene(3)
    vi.advanceTimersByTime(CAPTION_FIRST_MS - 1)
    expect(caption.visible.value).toBe(false)
    vi.advanceTimersByTime(1)

    expect(caption.visible.value).toBe(true)
    expect(caption.shown.value).toBe(3)
  })

  it('collapses to a chip after the fresh delay', () => {
    const caption = start()
    vi.advanceTimersByTime(CAPTION_FIRST_MS)

    vi.advanceTimersByTime(CAPTION_FRESH_MS)

    expect(caption.open.value).toBe(false)
  })

  it('fades out, swaps to the new scene, then comes back open after a delay', async () => {
    const caption = start()
    vi.advanceTimersByTime(CAPTION_FIRST_MS + CAPTION_FRESH_MS)

    await changeScene(2)
    expect(caption.visible.value).toBe(false)
    expect(caption.shown.value).toBe(0)
    vi.advanceTimersByTime(CAPTION_SWAP_MS)

    expect(caption.shown.value).toBe(2)
    expect(caption.visible.value).toBe(false)
    vi.advanceTimersByTime(CAPTION_DELAY_MS - CAPTION_SWAP_MS)
    expect(caption.visible.value).toBe(true)
    expect(caption.open.value).toBe(true)
  })

  it('restarts the fresh delay from the latest scene change', async () => {
    const caption = start()
    vi.advanceTimersByTime(CAPTION_FIRST_MS + CAPTION_FRESH_MS - 1000)

    await changeScene(1)
    vi.advanceTimersByTime(CAPTION_DELAY_MS + 2000)

    expect(caption.open.value).toBe(true)
  })

  it('swaps at once when motion is off', async () => {
    instant = true
    const caption = start()

    await changeScene(3)

    expect(caption.shown.value).toBe(3)
  })

  it('stays open while hovered or focused once the fresh delay is over', () => {
    const caption = start()
    vi.advanceTimersByTime(CAPTION_FIRST_MS + CAPTION_FRESH_MS)

    caption.setHovered(true)
    expect(caption.open.value).toBe(true)
    caption.setHovered(false)
    caption.setFocused(true)
    expect(caption.open.value).toBe(true)
    caption.setFocused(false)

    expect(caption.open.value).toBe(false)
  })

  it('stays open while pinned, across scene changes', async () => {
    const caption = start()
    caption.togglePinned()

    await changeScene(1)
    vi.advanceTimersByTime(CAPTION_SWAP_MS)
    expect(caption.visible.value).toBe(true)
    vi.advanceTimersByTime(CAPTION_FRESH_MS * 2)

    expect(caption.open.value).toBe(true)
  })

  it('stops its timers when its owner goes away', () => {
    start()

    scope.stop()

    expect(vi.getTimerCount()).toBe(0)
  })
})
