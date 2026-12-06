export const UI_SOUNDS = ['hover', 'click', 'play', 'page', 'toast', 'success', 'error']

export const DEFAULT_VOLUME = 40

const GAIN = { hover: 0.3, click: 0.7, play: 1, page: 0.5, toast: 0.8, success: 1, error: 0.85 }
// A burst of the same sound (fast hover across tiles, double clicks) plays once.
const COOLDOWN_MS = {
  hover: 60,
  click: 50,
  play: 500,
  page: 200,
  toast: 250,
  success: 1000,
  error: 250
}
// A hover tick right after another sound (the click on the tile under the pointer) is noise.
const HOVER_QUIET_MS = 150
const MAX_VOICES = 4

/**
 * Short UI sounds through Web Audio: decoded once, then started with no latency.
 * @param {object} options
 * @param {Record<string, string>} options.urls sound name -> file URL
 * @param {() => AudioContext} [options.createContext]
 * @param {(url: string) => Promise<ArrayBuffer>} [options.fetchBytes]
 * @param {() => number} [options.now] milliseconds
 * @param {(message: string) => void} [options.onError]
 */
export function createUiSound({
  urls,
  createContext = () => new AudioContext(),
  fetchBytes = (url) => fetch(url).then((response) => response.arrayBuffer()),
  now = () => performance.now(),
  onError = () => {}
}) {
  const buffers = new Map()
  const lastPlayed = new Map()
  let lastAny = -Infinity
  let voices = 0
  let context = null
  let master = null
  let enabled = true
  let volume = DEFAULT_VOLUME
  let suppressed = false

  // Perceived loudness is closer to the square of the gain than to the gain itself.
  const applyVolume = () => {
    if (master) master.gain.value = (volume / 100) ** 2
  }

  async function load() {
    try {
      context = createContext()
      master = context.createGain()
      master.connect(context.destination)
      applyVolume()
    } catch (error) {
      onError(`Web Audio is unavailable: ${error}`)
      return
    }
    await Promise.all(
      Object.entries(urls).map(async ([name, url]) => {
        try {
          buffers.set(name, await context.decodeAudioData(await fetchBytes(url)))
        } catch (error) {
          onError(`Failed to load the ${name} sound: ${error}`)
        }
      })
    )
  }

  /** @returns {boolean} whether the sound started */
  function play(name) {
    if (!enabled || suppressed || volume <= 0) return false
    const buffer = buffers.get(name)
    if (!buffer || voices >= MAX_VOICES) return false
    const at = now()
    if (at - (lastPlayed.get(name) ?? -Infinity) < COOLDOWN_MS[name]) return false
    if (name === 'hover' && at - lastAny < HOVER_QUIET_MS) return false
    lastPlayed.set(name, at)
    if (name !== 'hover') lastAny = at

    if (context.state === 'suspended') context.resume().catch(() => {})
    const source = context.createBufferSource()
    const gain = context.createGain()
    source.buffer = buffer
    gain.gain.value = GAIN[name] ?? 1
    source.connect(gain)
    gain.connect(master)
    voices++
    source.onended = () => {
      voices--
      source.disconnect()
      gain.disconnect()
    }
    source.start()
    return true
  }

  return {
    load,
    play,
    setEnabled: (on) => (enabled = !!on),
    setVolume(value) {
      volume = Math.min(100, Math.max(0, Number(value) || 0))
      applyVolume()
    },
    setSuppressed: (on) => (suppressed = !!on),
    get loaded() {
      return buffers.size
    }
  }
}
