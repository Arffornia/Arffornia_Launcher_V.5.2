import { describe, expect, it } from 'vitest'
import { loadFailure, siteViewerUrl } from '../../../src/renderer/src/js/siteViewer'

describe('siteViewerUrl', () => {
  it('points at the signed-in player in launcher embed mode', () => {
    const url = siteViewerUrl('https://arffornia.com', 'Steve', { locale: 'fr', theme: 'light' })

    expect(url).toBe('https://arffornia.com/progression/Steve?embed=launcher&theme=light&locale=fr')
  })

  it('encodes the player name', () => {
    const url = siteViewerUrl('https://arffornia.com', 'a/../b?x', { locale: 'en', theme: 'dark' })

    expect(new URL(url).pathname).toBe('/progression/a%2F..%2Fb%3Fx')
  })

  it('is null when nobody is signed in', () => {
    expect(siteViewerUrl('https://arffornia.com', '', { locale: 'en', theme: 'dark' })).toBeNull()
  })
})

describe('loadFailure', () => {
  it.each([
    [{ httpCode: 200 }, null],
    [{ httpCode: 404 }, 'no_progression'],
    [{ httpCode: 503 }, 'error'],
    [{ netError: -106 }, 'error'],
    [{ netError: -3 }, null]
  ])('%j -> %s', (load, expected) => {
    expect(loadFailure(load)).toBe(expected)
  })
})
