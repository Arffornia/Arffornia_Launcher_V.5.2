// Below 0.8 the milestone captions (11 px in the world) are no longer readable.
const MIN_ZOOM = 0.8
const MAX_ZOOM = 1
// World width shown at the opening zoom, when the window allows it: the open stage and its neighbours.
const WORLD_SHOWN = 1150

/**
 * Zoom of the Paliers tree when it opens. It scales with the window; the viewer's own is fixed, made for the
 * website's full-width page.
 * @returns {number} the opening zoom for a view `width` px wide
 */
export function openingZoom(width) {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, width / WORLD_SHOWN))
}
