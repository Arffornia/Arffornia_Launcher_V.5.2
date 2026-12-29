// Two looks the owner refuses, whatever the page: a card with a coloured border on one side only
// (use a thin orange ring all round), and teal, cyan or blue to say something (orange is the colour).
import { describe, expect, it } from 'vitest'
import fs from 'fs'
import path from 'path'

const RENDERER = path.resolve(__dirname, '../../../src/renderer')
const ASSETS = path.join(RENDERER, 'src/assets')
const SITE = path.join(ASSETS, 'site')
// Generated or vendored: tokens.css names the palette, the progression graph is changed at its source.
const NOT_OURS = [path.join(ASSETS, 'tokens.css'), path.join(RENDERER, 'src/vendor')]
// stages.css dresses that graph, whose finished steps are still teal.
const GRAPH_CSS = path.join(ASSETS, 'stages.css')

const NEUTRAL = /^(0|none|inherit|transparent)\b|var\(--(ui-b1|ui-b2|ui-line)\)/
const TEAL_NAMES = /--arf-color-brand-teal|--ui-teal|--arf-second|--teal|\b(cyan|teal|aqua|blue)\b/i

function rulesOf(css) {
  const flat = css.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...flat.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim().replace(/\s+/g, ' '),
    body
  }))
}

const valueOf = (body, property) =>
  body.match(new RegExp(`(?:^|[;\\s])${property}\\s*:\\s*([^;]+)`))?.[1].trim()

const chromaOf = (rgb) => Math.max(...rgb) - Math.min(...rgb)

function isNeutral(value) {
  const colours = coloursOf(value)
  // A shadow this light only gives relief.
  const alpha = Number(value.match(/rgba\([^)]*,\s*([\d.]+)\)/)?.[1] ?? 1)
  if (alpha <= 0.2) return true
  return (
    NEUTRAL.test(value.trim()) || (colours.length > 0 && colours.every((c) => chromaOf(c) < 40))
  )
}

function hasOneSidedBorder({ selector, body }) {
  // A turning ring (loading) is a circle with one coloured quarter, not a card.
  if (valueOf(body, 'border-radius') === '50%') return false
  const sides = body.matchAll(
    /border-(?:left|right|top|bottom|inline-start|inline-end|block-start|block-end)(?:-color)?\s*:\s*([^;]+)/g
  )
  if ([...sides].some(([, value]) => !isNeutral(value))) return true

  const insets = body.matchAll(
    /inset\s+(?:-?[1-9][\d.]*px\s+0|0\s+-?[1-9][\d.]*px)(?:\s+0){1,2}\s+([^;,(]+(?:\([^)]*\))?)/g
  )
  if ([...insets].some(([, colour]) => !isNeutral(colour))) return true

  const isStripe =
    /::(before|after)/.test(selector) &&
    parseFloat(valueOf(body, 'width')) <= 5 &&
    /(?:^|[;\s])(left|right)\s*:\s*0/.test(body) &&
    !!valueOf(body, 'top') &&
    !!valueOf(body, 'bottom')
  return isStripe
}

function isTealOrBlue([r, g, b]) {
  const max = Math.max(r, g, b)
  const chroma = chromaOf([r, g, b])
  if (chroma < 40 || max === r) return false
  const hue = max === g ? 120 + (60 * (b - r)) / chroma : 240 + (60 * (r - g)) / chroma
  return hue > 155 && hue < 255
}

function coloursOf(text) {
  const hexes = [...text.matchAll(/#([0-9a-f]{6})(?:[0-9a-f]{2})?\b/gi)].map(([, hex]) =>
    [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16))
  )
  const rgbs = [...text.matchAll(/rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/g)].map((m) =>
    m.slice(1, 4).map(Number)
  )
  return [...hexes, ...rgbs]
}

const usesTeal = ({ body }) => TEAL_NAMES.test(body) || coloursOf(body).some(isTealOrBlue)

function styleFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (NOT_OURS.includes(full) || full === SITE) return []
    if (entry.isDirectory()) return styleFiles(full)
    return /\.(css|vue)$/.test(entry.name) ? [full] : []
  })
}

function cssOf(file) {
  const source = fs.readFileSync(file, 'utf8')
  if (!file.endsWith('.vue')) return source
  return [...source.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')
}

const offenders = (files, isBad) =>
  files.flatMap((file) =>
    rulesOf(cssOf(file))
      .filter(isBad)
      .map((rule) => `${path.relative(RENDERER, file)}: ${rule.selector}`)
  )

describe('style rules', () => {
  it('put no coloured border on one side only', () => {
    expect(offenders(styleFiles(RENDERER), hasOneSidedBorder)).toEqual([])
  })

  it('use no teal, cyan or blue outside the progression graph', () => {
    const files = styleFiles(RENDERER).filter((file) => file !== GRAPH_CSS)

    expect(offenders(files, usesTeal)).toEqual([])
  })

  it('know every one-sided border of the styles copied from the website', () => {
    const files = fs
      .readdirSync(SITE)
      .filter((name) => name.endsWith('.css'))
      .map((name) => path.join(SITE, name))

    // The podium is undone in launcher.css; the launcher has no badge board and no site menu.
    expect(offenders(files, hasOneSidedBorder)).toEqual([
      'src/assets/site/badges.css: .badges-board__row.is-podium',
      'src/assets/site/home.css: .r1 .home-pl__plate',
      'src/assets/site/ui.css: .ui-nav__links .ui-nav__tile[aria-current="page"]'
    ])
    const launcher = fs.readFileSync(path.join(ASSETS, 'launcher.css'), 'utf8')
    expect(launcher).toMatch(
      /\.lf :is\(\.arf-toast__card, \.home-pl__plate, \.cap\) \{\s*box-shadow: none;/
    )
  })

  it('turn the teal messages and focus rings of the website to orange in both themes', () => {
    const themes = fs
      .readFileSync(path.join(ASSETS, 'launcher-theme.css'), 'utf8')
      .split("\n[data-theme='light']")

    for (const theme of themes) {
      for (const name of ['--arf-focus', '--ui-info-tone', '--ui-info-ink']) {
        expect(theme).toMatch(new RegExp(`${name}: var\\(--ui-(accent|accent-big|orange2)\\);`))
      }
    }
  })

  it.each([
    ['.card { border-left: 3px solid var(--ui-orange); }'],
    ['.card { border-top-color: #ff9a3c; }'],
    ['.card { border-bottom: 2px solid rgba(255, 115, 0, 0.6); }'],
    ['.card { box-shadow: inset 3px 0 0 var(--ui-orange); }'],
    ['.card { box-shadow: 0 1px 2px #000, inset 0 2px 0 var(--ui-orange); }'],
    ['.card::before { left: 0; top: 6px; bottom: 0; width: 3px; background: red; }']
  ])('catch the one-sided border of %s', (css) => {
    expect(rulesOf(css).some(hasOneSidedBorder)).toBe(true)
  })

  it.each([
    ['.row { border-top: 1px solid var(--ui-b1); }'],
    ['.card { box-shadow: inset 0 0 0 1px var(--ui-orange); }'],
    ['.spinner { border-top-color: var(--ui-orange); border-radius: 50%; }']
  ])('accept %s', (css) => {
    expect(rulesOf(css).some(hasOneSidedBorder)).toBe(false)
  })

  it.each([
    ['.a { color: #2fd1c1; }'],
    ['.a { color: var(--ui-teal); }'],
    ['.a { background: rgba(60, 140, 255, 0.4); }']
  ])('catch the colour of %s', (css) => {
    expect(rulesOf(css).some(usesTeal)).toBe(true)
  })
})
