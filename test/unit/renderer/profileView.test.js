import { describe, expect, it } from 'vitest'
import {
  badgeCards,
  formatLongDate,
  formatRelative,
  formatWeekday,
  roman,
  sortBadges
} from '../../../src/renderer/src/js/profileView'

const card = (id, earned, extra = {}) => ({ id, earned, points: 1, share: null, ...extra })

describe('profile view helpers', () => {
  it('writes series levels in roman numerals like the website, digits past ten', () => {
    expect([1, 4, 10, 11].map(roman)).toEqual(['I', 'IV', 'X', '11'])
  })

  it('formats dates and weekdays in the UI language', () => {
    expect(formatLongDate('2025-11-13T18:00:00+00:00', 'fr')).toBe('13 nov. 2025')
    expect(formatLongDate('2025-11-13T18:00:00+00:00', 'en')).toBe('Nov 13, 2025')
    expect(formatLongDate(null, 'en')).toBe('')
    expect(formatWeekday('2026-12-07', 'fr')).toBe('Lun.')
    expect(formatWeekday('2026-12-07', 'en')).toBe('Mon')
  })

  it('says how long ago something happened, like Carbon diffForHumans', () => {
    const now = Date.parse('2026-12-06T12:00:00Z')

    expect(formatRelative('2026-12-01T12:00:00Z', 'fr', { now })).toBe('il y a 5 jours')
    expect(formatRelative('2026-12-01T12:00:00Z', 'en', { now })).toBe('5 days ago')
    expect(formatRelative('2026-12-06T11:57:00Z', 'en', { now })).toBe('3 minutes ago')
  })

  it('reads an empty badge wall sent as a JSON list', () => {
    expect(badgeCards([])).toEqual([])
    expect(badgeCards({ a: [card('x', true)], b: [card('y', false)] }).map((c) => c.id)).toEqual([
      'x',
      'y'
    ])
  })

  it('sorts earned badges first, newest or rarest, like the website wall', () => {
    const cards = [
      card('locked', false),
      card('old', true, { unlocked_at: '2026-01-01T00:00:00Z', points: 25 }),
      card('new', true, { unlocked_at: '2026-06-01T00:00:00Z', share: 0.4 })
    ]

    expect(sortBadges(cards, 'catalogue').map((c) => c.id)).toEqual(['locked', 'old', 'new'])
    expect(sortBadges(cards, 'date').map((c) => c.id)).toEqual(['new', 'old', 'locked'])
    expect(sortBadges(cards, 'rarity').map((c) => c.id)).toEqual(['new', 'old', 'locked'])
  })
})
