// Minecraft skins for the CSS 3D players (.ui-mc in assets/site/ui.css), as on the website
// (Arffornia_Website app/Support/Skin.php and resources/js/mc-skin.ts).

const SKIN_BASE = 'https://minotar.net/skin/'
export const FALLBACK_SKIN = `${SKIN_BASE}MHF_Steve`

/** Texture URL, by UUID when there is one: a name can change hands. */
export function skinUrl(uuid, name) {
  const compact = typeof uuid === 'string' ? uuid.replace(/-/g, '').toLowerCase() : ''
  const key = /^[0-9a-f]{32}$/.test(compact) ? compact : name || 'MHF_Steve'
  return SKIN_BASE + encodeURIComponent(key)
}

/**
 * Old 64x32 skins have no left limbs or outer layer, slim skins have three-pixel arms, and an old
 * skin whose hat area is fully opaque has no hat (the game ignores it).
 * @param {(x: number, y: number) => number} alpha alpha channel of the texture
 */
export function skinTraits(width, height, alpha) {
  const legacy = height * 2 === width
  const scale = width / 64
  const at = (x, y) => alpha(Math.floor(x * scale), Math.floor(y * scale))
  let hat = true
  if (legacy) {
    hat = false
    for (let y = 0; y < 16 && !hat; y++)
      for (let x = 32; x < 64 && !hat; x++) if (at(x, y) < 128) hat = true
  }
  const slim = !legacy && at(54, 20) === 0 && at(55, 31) === 0
  return { legacy, slim, hat }
}

const cache = new Map()

/** Traits of a texture, or null when it cannot load (unknown player). */
export function readSkinTraits(url) {
  if (!cache.has(url)) {
    cache.set(
      url,
      new Promise((resolve) => {
        const image = new Image()
        image.crossOrigin = 'anonymous'
        image.onload = () => {
          try {
            const canvas = document.createElement('canvas')
            canvas.width = image.naturalWidth
            canvas.height = image.naturalHeight
            const context = canvas.getContext('2d', { willReadFrequently: true })
            context.drawImage(image, 0, 0)
            const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
            resolve(
              skinTraits(
                canvas.width,
                canvas.height,
                (x, y) => data[(y * canvas.width + x) * 4 + 3]
              )
            )
          } catch {
            resolve({
              legacy: image.naturalHeight * 2 === image.naturalWidth,
              slim: false,
              hat: true
            })
          }
        }
        image.onerror = () => resolve(null)
        image.src = url
      })
    )
  }
  return cache.get(url)
}
