const MAX_WAIT_MS = 3000

/**
 * Encryption is asynchronous: closing the launcher right after a sign-in would lose the session.
 * The wait is capped, a keyring prompt left open must not keep the launcher running.
 * @param {{ settled(): Promise<unknown> }} store
 */
export function waitForSaves(store) {
  let timer
  const cap = new Promise((resolve) => (timer = setTimeout(resolve, MAX_WAIT_MS)))
  return Promise.race([store.settled(), cap]).finally(() => clearTimeout(timer))
}

/**
 * @param {Electron.App} app
 * @param {{ isSaving(): boolean, settled(): Promise<unknown> }} store
 */
export function quitAfterSaves(app, store) {
  let hasWaited = false
  app.on('will-quit', (event) => {
    if (hasWaited || !store.isSaving()) return
    event.preventDefault()
    waitForSaves(store).then(() => {
      hasWaited = true
      app.quit()
    })
  })
}
