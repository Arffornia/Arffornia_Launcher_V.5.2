// The Paliers page embeds the website's progression viewer (src/main/siteViewer.js guards it).

/**
 * @param {string} website the environment's website, e.g. https://arffornia.com
 * @param {string | null | undefined} player the signed-in player's name
 * @param {{ locale: string, theme: string }} options
 * @returns {string | null} null when nobody is signed in
 */
export function siteViewerUrl(website, player, { locale, theme }) {
  if (!player) return null
  const url = new URL(`/progression/${encodeURIComponent(player)}`, website)
  url.searchParams.set('embed', 'launcher')
  url.searchParams.set('theme', theme === 'light' ? 'light' : 'dark')
  url.searchParams.set('locale', locale === 'fr' ? 'fr' : 'en')
  return url.href
}

// Chromium's "aborted": a newer navigation replaced this one, not a failure.
const ERR_ABORTED = -3

/**
 * @param {{ httpCode?: number, netError?: number }} load
 * @returns {'no_progression' | 'error' | null} the page state for a failed load, null when it loaded
 */
export function loadFailure({ httpCode, netError }) {
  if (netError !== undefined) return netError === ERR_ABORTED || netError === 0 ? null : 'error'
  if (httpCode === 404) return 'no_progression'
  return httpCode >= 400 ? 'error' : null
}
