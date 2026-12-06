const CLICKABLE =
  'button, a[href], select, [role="tab"], [role="switch"], [role="radio"], input[type="checkbox"]'

/**
 * Plays the interface sounds for the whole launcher from a few global hooks, so pages and
 * components need no sound code.
 * @param {{ play: (name: string) => boolean }} sound
 * @param {{ router: import('vue-router').Router, notifications: object, root?: Document }} hooks
 * @returns {() => void} removes every hook
 */
export function installUiSounds(sound, { router, notifications, root = document }) {
  function onClick(event) {
    const target = event.target.closest?.(CLICKABLE)
    if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return
    if (target.closest('.lb-play')) sound.play('play')
    // In-app links change the page, which has its own sound.
    else if (!target.matches('a[href^="#/"]')) sound.play('click')
  }

  function onPointerOver(event) {
    const tile = event.target.closest?.('.lf-nav__it')
    if (tile && !tile.contains(event.relatedTarget)) sound.play('hover')
  }

  root.addEventListener('click', onClick, true)
  root.addEventListener('pointerover', onPointerOver)
  const stopRouter = router.afterEach((to, from, failure) => {
    if (!failure && from.matched.length && to.path !== from.path) sound.play('page')
  })
  const stopNotifications = notifications.$onAction(({ name, args, after }) => {
    if (name === 'addNotification') after(() => sound.play(args[1] === 'error' ? 'error' : 'toast'))
  })

  return () => {
    root.removeEventListener('click', onClick, true)
    root.removeEventListener('pointerover', onPointerOver)
    stopRouter()
    stopNotifications()
  }
}
