import { onUnmounted, ref, watch } from 'vue'

export const INSTALL_CHECK_MS = 5 * 60_000

/**
 * What is left to install, looked up only while `isWanted` is true and then every few minutes: an
 * update can come out while the player waits. Null until known.
 * @param {import('vue').Ref<boolean>} isWanted
 * @returns {import('vue').Ref<'ready' | 'update' | 'missing' | null>}
 */
export function useInstallState(isWanted) {
  const installState = ref(null)
  let timer = null
  let lastCheck = 0

  async function check() {
    const id = ++lastCheck
    let state = null
    try {
      state = await window.api.getInstallState()
    } catch (error) {
      window.api.logger('error', `Failed to check the installation: ${error}`)
    }
    if (id === lastCheck) installState.value = state
  }

  function stop() {
    clearInterval(timer)
    lastCheck++
    installState.value = null
  }

  watch(
    isWanted,
    (wanted) => {
      stop()
      if (!wanted) return
      check()
      timer = setInterval(check, INSTALL_CHECK_MS)
    },
    { immediate: true }
  )
  onUnmounted(stop)

  return installState
}
