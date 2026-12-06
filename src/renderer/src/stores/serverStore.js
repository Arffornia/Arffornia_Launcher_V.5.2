import { defineStore } from 'pinia'
import { ref } from 'vue'
import { fetchServerStatus } from '../js/mcstatusAPI'

export const SERVER_POLL_MS = 60_000

/**
 * Server state from mcstatus: 'open', 'closed' (the server answered offline) or 'unknown' (the
 * status service could not be reached; the play button stays usable then).
 */
export function readServerStatus(data) {
  if (!data || typeof data !== 'object' || data.online !== true) {
    return {
      state: data && data.online === false ? 'closed' : 'unknown',
      online: 0,
      max: 0,
      players: []
    }
  }
  const list = Array.isArray(data.players?.list) ? data.players.list : []
  return {
    state: 'open',
    online: Number(data.players?.online) || 0,
    max: Number(data.players?.max) || 0,
    players: list
      .filter((p) => p && typeof p.name_clean === 'string' && p.name_clean)
      .map((p) => ({ name: p.name_clean, uuid: typeof p.uuid === 'string' ? p.uuid : null }))
  }
}

export const useServerStore = defineStore('server', () => {
  const state = ref('unknown')
  const online = ref(0)
  const max = ref(0)
  const players = ref([])
  let timer = null

  async function refresh() {
    let status
    try {
      status = readServerStatus(await fetchServerStatus())
    } catch (error) {
      window.api.logger('error', `Failed to fetch server status: ${error}`)
      status = readServerStatus(null)
    }
    state.value = status.state
    online.value = status.online
    max.value = status.max
    players.value = status.players
  }

  function startPolling() {
    clearInterval(timer)
    refresh()
    timer = setInterval(refresh, SERVER_POLL_MS)
  }

  function stopPolling() {
    clearInterval(timer)
    timer = null
  }

  return { state, online, max, players, refresh, startPolling, stopPolling }
})
