// Formatting and badge-wall rules of the website profile (resources/views/pages/users/profile.blade.php,
// resources/js/badges.ts), for the launcher's Profile page.

const intlLocale = (locale) => (locale === 'fr' ? 'fr-FR' : 'en-US')

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']

/** Level of a badge series as the website writes it (I to X, then digits). */
export function roman(level) {
  return ROMAN[level] || String(level)
}

/** "13 nov. 2025" / "Nov 13, 2025", or '' for a missing or invalid date. */
export function formatLongDate(value, locale) {
  const date = new Date(value)
  if (!value || Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(intlLocale(locale), {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  })
}

const STEPS = [
  ['year', 365 * 86400],
  ['month', 30 * 86400],
  ['week', 7 * 86400],
  ['day', 86400],
  ['hour', 3600],
  ['minute', 60],
  ['second', 1]
]

/** "il y a 5 jours" / "5 days ago" ("5d ago" with style narrow), as Carbon's diffForHumans. */
export function formatRelative(value, locale, { now = Date.now(), style = 'long' } = {}) {
  const time = new Date(value).getTime()
  if (!value || Number.isNaN(time)) return ''
  const seconds = Math.round((time - now) / 1000)
  const [unit, size] = STEPS.find(([, s]) => Math.abs(seconds) >= s) ?? STEPS.at(-1)
  return new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'always', style }).format(
    Math.trunc(seconds / size),
    unit
  )
}

/** "Lun." / "Mon": the short weekday of a Y-m-d day, capitalised. */
export function formatWeekday(day, locale) {
  const date = new Date(`${day}T12:00:00Z`)
  if (Number.isNaN(date.getTime())) return ''
  const name = date.toLocaleDateString(intlLocale(locale), { weekday: 'short', timeZone: 'UTC' })
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** The cards of a badge wall in catalogue order; `categories` is `{}` or `[]` when empty. */
export function badgeCards(categories) {
  return Object.values(categories || {}).flat()
}

/** Sorts like the website wall: earned first, then newest, or rarest (tier points when no share). */
export function sortBadges(cards, mode) {
  const earned = (card) => (card.earned ? 0 : 1)
  const share = (card) => (card.share == null ? 2 : Number(card.share))
  const sorted = [...cards]
  if (mode === 'date') {
    sorted.sort(
      (a, b) => earned(a) - earned(b) || (b.unlocked_at ?? '').localeCompare(a.unlocked_at ?? '')
    )
  } else if (mode === 'rarity') {
    sorted.sort(
      (a, b) => earned(a) - earned(b) || share(a) - share(b) || (b.points ?? 0) - (a.points ?? 0)
    )
  }
  return sorted
}
