import { defineStore } from 'pinia'
import { ref } from 'vue'
import { fetchBestPlayersByPoint } from '../js/arfforniaApi.js'

export const usePodiumStore = defineStore('podium', () => {
  const bestPlayers = ref([])
  const loaded = ref(false)

  const fetchData = async () => {
    try {
      const data = await fetchBestPlayersByPoint(3)
      bestPlayers.value = Array.isArray(data)
        ? data.filter((p) => p && typeof p.name === 'string').slice(0, 3)
        : []
    } catch (err) {
      bestPlayers.value = []
      window.api.logger('error', `Failed to fetch best players: ${err}`)
    } finally {
      loaded.value = true
    }
  }

  return { bestPlayers, loaded, fetchData }
})
