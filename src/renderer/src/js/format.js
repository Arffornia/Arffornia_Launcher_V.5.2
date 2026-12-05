/** A CSS url() for an https image from an API, or null when the value is not one. */
export function cssImageUrl(value) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:'
      ? `url("${url.href.replace(/["\\]/g, encodeURIComponent)}")`
      : null
  } catch {
    return null
  }
}

/** Thousands grouped as "8 844 056" in French: the display fonts lack the narrow no-break space. */
export function formatNumber(value, locale) {
  return Number(value || 0)
    .toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-US')
    .replace(/\s/g, '\u00a0')
}

/** Short day and month ("4 déc.", "Dec 4"), or '' for a missing or invalid date. */
export function formatShortDate(value, locale) {
  const date = new Date(value)
  if (!value || Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-US', {
    day: 'numeric',
    month: 'short'
  })
}
