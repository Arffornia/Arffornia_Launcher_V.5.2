// Opening view of the Paliers tree: the open stage at the left edge, its first row at the top, at a
// zoom that scales with the window. The viewer's own opening view uses one fixed zoom, made for the
// website's full-width page.

// Must match the viewer's pinned stage band (STAGE_BAND + 6 in view.ts).
const BAND = 36
const LABEL_ROOM = 240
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
    const w = stage.clientWidth
    if (!w) return
    const k = openingZoom(w)
    const x =
      worldWidth * k <= w
        ? (w - worldWidth * k) / 2
        : Math.max(w - worldWidth * k - 16, 16 - Math.max(0, start.x - LABEL_ROOM) * k)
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

const PIN_LEFT = 10
const PIN_TOP = 40

/**
 * Keeps each row's graph name readable: the viewer writes it left of the row's first milestone, often
 * stages away from the open one. When that name is out of view, a copy is pinned to the left edge of
 * the row. Returns a function that removes the pins.
 */
export function pinRowLabels(host) {
  const stage = host.querySelector('.arf-pg__stage')
  const world = host.querySelector('.arf-pg__world')
  if (!stage || !world) return () => {}
  const layer = document.createElement('div')
  layer.className = 'lst-pins'
  layer.setAttribute('aria-hidden', 'true')
  stage.insertBefore(layer, stage.querySelector('.arf-pg__legend'))
  const pins = []

  const pin = (i) => {
    if (!pins[i]) {
      const el = document.createElement('span')
      el.className = 'lst-pin'
      el.append(document.createElement('img'), document.createElement('b'))
      layer.append(el)
      pins[i] = el
    }
    return pins[i]
  }

  let frame = 0
  const update = () => {
    frame = 0
    const box = stage.getBoundingClientRect()
    const rows = world.querySelector('.arf-pg__rows')
    const heads = rows ? [...rows.querySelectorAll('.arf-pg__row-head')] : []
    const rules = rows ? [...rows.querySelectorAll('.arf-pg__row-rule')] : []
    let used = 0
    heads.forEach((head, i) => {
      const top = rules[i]?.getBoundingClientRect().top - box.top
      const bottom = (rules[i + 1]?.getBoundingClientRect().top ?? box.bottom) - box.top
      const label = head.getBoundingClientRect()
      const offscreen = label.right - box.left < PIN_LEFT + 4 || label.left - box.left > box.width
      if (!offscreen || bottom < PIN_TOP + 24 || top > box.height - 24) return
      const el = pin(used++)
      const img = el.firstChild
      const href = head.querySelector('image')?.getAttribute('href')
      if (href) img.src = href
      img.hidden = !href
      el.lastChild.textContent = head.querySelector('text')?.textContent ?? ''
      el.style.transform = `translate(${PIN_LEFT}px, ${Math.min(Math.max(top + 6, PIN_TOP), bottom - 28)}px)`
      el.hidden = false
    })
    for (let i = used; i < pins.length; i++) pins[i].hidden = true
  }
  const schedule = () => (frame ||= requestAnimationFrame(update))
  const watch = new MutationObserver(schedule)
  watch.observe(world, { attributes: true, attributeFilter: ['transform'], childList: true })
  const resize = new ResizeObserver(schedule)
  resize.observe(stage)
  schedule()
  return () => {
    cancelAnimationFrame(frame)
    watch.disconnect()
    resize.disconnect()
    layer.remove()
  }
}
