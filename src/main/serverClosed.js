import axios from 'axios'

const STATUS_ENDPOINT = 'https://api.mcstatus.io/v2/status/java/'
const TIMEOUT_MS = 3000

/**
 * True when the status service says that the game server is offline. Same source as the Play button
 * (renderer js/mcstatusAPI.js); an unreachable service never keeps a player out.
 * @param {string} server `host:port`
 * @param {{ logger: { warn: Function } }} options
 */
export async function isServerClosed(server, { logger }) {
  try {
    const { data } = await axios.get(`${STATUS_ENDPOINT}${server}`, { timeout: TIMEOUT_MS })
    return data?.online === false
  } catch (error) {
    logger.warn(`Server status unavailable before the start: ${error.message}`)
    return false
  }
}
