// Scroll reveals of the home page. They replay: an element that drops below the fold (you scrolled
// up) is reset, so it plays again on the way down. Scrolling up never replays anything.
//
// Two observers: one reveals an element once it is 12 % into the view, the other resets it only when
// it is entirely below the view. A single observer with the 12 % margin cannot do both: its exit
// fires while the element's top is still inside the view, so the "below the view" test never held
// unless one wheel step jumped past the whole margin, and most reveals played only once.

const STAGGER_MS = 85
const REVEAL_MARGIN = '0px 0px -12% 0px'
let revealer = null
let resetter = null
const callbacks = new WeakMap()
const timers = new WeakMap()

export const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

function reveal(entries) {
  let order = 0
  for (const entry of entries) {
    const el = entry.target
    if (!entry.isIntersecting || el.classList.contains('in') || timers.has(el)) continue
    timers.set(
      el,
      setTimeout(() => {
        timers.delete(el)
        el.classList.add('in')
        callbacks.get(el)?.(el)
      }, order++ * STAGGER_MS)
    )
  }
}

function reset(entries) {
  // An element shorter than the margin at the very end of the page (the footer) is never 12 % in:
  // it reveals once it is entirely in view.
  reveal(entries.filter((entry) => entry.intersectionRatio >= 0.99))
  for (const entry of entries) {
    if (entry.isIntersecting || !entry.rootBounds) continue
    if (entry.boundingClientRect.top < entry.rootBounds.bottom) continue
    const el = entry.target
    clearTimeout(timers.get(el))
    timers.delete(el)
    el.classList.remove('in')
  }
}

/** Starts the reveals inside `root` (the scrolling element). Returns a stop function. */
export function startReveals(root) {
  if (reducedMotion() || typeof IntersectionObserver === 'undefined') return () => {}
  revealer = new IntersectionObserver(reveal, { root, rootMargin: REVEAL_MARGIN })
  resetter = new IntersectionObserver(reset, { root, threshold: [0, 1] })
  pending.forEach(observe)
  pending.clear()
  return () => {
    revealer?.disconnect()
    resetter?.disconnect()
    revealer = resetter = null
  }
}

const pending = new Set()

function observe(el) {
  revealer.observe(el)
  resetter.observe(el)
}

/** v-rv: `v-rv` or `v-rv="onReveal"`; the element also needs the data-rv attribute. */
export const vReveal = {
  mounted(el, binding) {
    if (typeof binding.value === 'function') callbacks.set(el, binding.value)
    if (revealer) observe(el)
    else pending.add(el)
  },
  updated(el, binding) {
    if (typeof binding.value === 'function') callbacks.set(el, binding.value)
  },
  unmounted(el) {
    pending.delete(el)
    clearTimeout(timers.get(el))
    timers.delete(el)
    revealer?.unobserve(el)
    resetter?.unobserve(el)
  }
}
