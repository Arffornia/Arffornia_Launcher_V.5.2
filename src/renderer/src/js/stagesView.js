// Opening view of the Paliers tree: the open stage at the left edge, its first row at the top, at a
// zoom that scales with the window. The viewer's own opening view uses one fixed zoom, made for the
// website's full-width page.

import { nameColumn } from '../vendor/progression-graph/names.ts'

// Must match the viewer's pinned stage band (STAGE_BAND + 6 in view.ts).
const BAND = 36
// Below 0.8 the milestone captions (11 px in the world) are no longer readable.
const MIN_ZOOM = 0.8
const MAX_ZOOM = 1
// World width shown at the opening zoom, when the window allows it: the open stage and its neighbours.
const WORLD_SHOWN = 1150

/** @returns {number} the opening zoom for a view `width` px wide */
export function openingZoom(width) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, width / WORLD_SHOWN))
}

/**
 * Sets the opening view, then keeps it on resize until the player pans, zooms or picks something.
 * Returns a function that stops following resizes.
 * @param {import('../vendor/progression-graph/index.ts').ViewHandle} handle
 * @param {HTMLElement} host the element the viewer is mounted in
 */
export function frameView(handle, host, snapshot, state) {
  const columns = snapshot.layout.columns
  const worldWidth = columns.reduce((w, c) => Math.max(w, c.x + c.width), 0)
  const start = columns.find((c) => c.stage === state?.open_stage) ?? columns[0]
  const home = handle.getView()
  // The viewer's opening view already puts the first row of that stage at the top.
  const top = (BAND - home.y) / home.k
  const stage = host.querySelector('.arf-pg__stage')
  if (!stage) return () => {}

  const apply = () => {
    // The mod names keep the left of the view to themselves.
    const left = nameColumn(stage.clientWidth)
    const w = stage.clientWidth - left
    if (w <= 0) return
    const k = openingZoom(w)
    const x =
      left +
      (worldWidth * k <= w
        ? (w - worldWidth * k) / 2
        : Math.max(w - worldWidth * k - 16, 16 - start.x * k))
    handle.setView({ x, y: BAND - top * k, k })
  }
  apply()

  let moved = false
  const stop = () => (moved = true)
  const events = ['pointerdown', 'wheel', 'keydown']
  for (const e of events) host.addEventListener(e, stop, { passive: true, capture: true })
  const resize = new ResizeObserver(() => !moved && apply())
  resize.observe(stage)
  return () => {
    resize.disconnect()
    for (const e of events) host.removeEventListener(e, stop, { capture: true })
  }
}
