// Scroll reveals of the home page. They replay: an element that drops back below the fold (you
// scrolled up) is reset, so it plays again on the way down.

const STAGGER_MS = 85
let observer = null
let rootEl = null
const callbacks = new WeakMap()

export const reducedMotion = () =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** Starts the reveals inside `root` (the scrolling element). Returns a stop function. */
export function startReveals(root) {
  if (reducedMotion() || typeof IntersectionObserver === 'undefined') return () => {}
  rootEl = root
  observer = new IntersectionObserver(
    (entries) => {
      let order = 0
      for (const entry of entries) {
        const el = entry.target
        if (entry.isIntersecting) {
          if (el.classList.contains('in')) continue
          setTimeout(() => {
            el.classList.add('in')
            callbacks.get(el)?.(el)
          }, order++ * STAGGER_MS)
        } else if (entry.boundingClientRect.top > rootEl.getBoundingClientRect().bottom) {
          el.classList.remove('in')
        }
      }
    },
    { root, rootMargin: '0px 0px -12% 0px' }
  )
  pending.forEach((el) => observer.observe(el))
  pending.clear()
  return () => {
    observer?.disconnect()
    observer = null
  }
}

const pending = new Set()

/** v-rv: `v-rv` or `v-rv="onReveal"`; the element also needs the data-rv attribute. */
export const vReveal = {
  mounted(el, binding) {
    if (typeof binding.value === 'function') callbacks.set(el, binding.value)
    if (observer) observer.observe(el)
    else pending.add(el)
  },
  updated(el, binding) {
    if (typeof binding.value === 'function') callbacks.set(el, binding.value)
  },
  unmounted(el) {
    pending.delete(el)
    observer?.unobserve(el)
  }
}
