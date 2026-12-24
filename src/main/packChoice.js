import { withNetRetry } from './netRetry'

// Which pack an environment installs. Provisioning publishes config/packs.json:
//   { "schema": 1, "packs": { "production": "launcher", "staging": "demo-launcher" } }
// where each value is a folder next to it, holding modList.json, its lock, index.json and storage/.
// The pack follows the server of the environment, so changing it needs no launcher release.

export const DEFAULT_PACK = 'launcher'
const PACK_FOLDER = /^[a-z0-9]+(-[a-z0-9]+)*$/

export function packUrls(configUrl, pack) {
  const externalFilesUrl = new URL(`${pack}/`, configUrl).href
  return { modListUrl: new URL('modList.json', externalFilesUrl).href, externalFilesUrl }
}

/**
 * @param {object} options
 * @param {string} options.configUrl the environment's `config/` folder, ending with "/"
 * @param {string} options.environmentId
 * @param {(url: string) => Promise<string>} options.fetchText
 * @param {(url: string) => object} options.retry options of withNetRetry for a URL
 * @returns {Promise<string>} the pack folder; the default one when the file or the entry is absent
 * @throws when the file cannot be reached or is invalid: guessing would install the wrong pack
 */
export async function choosePack({ configUrl, environmentId, fetchText, retry }) {
  const url = new URL('packs.json', configUrl).href
  let text
  try {
    text = await withNetRetry(() => fetchText(url), retry(url))
  } catch (error) {
    if (error?.response?.status === 404) return DEFAULT_PACK
    throw error
  }
  const { schema, packs } = JSON.parse(text)
  if (schema !== 1 || !packs || typeof packs !== 'object') {
    throw new Error(`${url} has an unknown format`)
  }
  if (!Object.hasOwn(packs, environmentId)) return DEFAULT_PACK
  const pack = packs[environmentId]
  if (typeof pack !== 'string' || !PACK_FOLDER.test(pack)) {
    throw new Error(`${url} names an invalid pack for ${environmentId}`)
  }
  return pack
}
