// tokens.css is generated in Arffornia_Website (ui/tokens) and copied byte for byte here and in
// keycloak-theme-arffornia; a palette colour typed by hand drifts the day the palette changes.
import { describe, expect, it } from 'vitest'
import fs from 'fs'
import path from 'path'

const RENDERER = path.resolve(__dirname, '../../../src/renderer/src')
const TOKENS = path.join(RENDERER, 'assets/tokens.css')
// ui.css and home.css are copied byte for byte from Arffornia_Website (public/css), like tokens.css.
const SITE_CSS = path.join(RENDERER, 'assets/site')
// Vendored from Arffornia_Website as is (vendor/progression-graph/README.md): its fallback colours
// are the tokens' own values, and the launcher overrides them in assets/stages.css.
const VENDOR = path.join(RENDERER, 'vendor')

function styleFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return [SITE_CSS, VENDOR].includes(full) ? [] : styleFiles(full)
    return /\.(vue|css)$/.test(entry.name) && full !== TOKENS ? [full] : []
  })
}

function styleOf(file) {
  const source = fs.readFileSync(file, 'utf8')
  return file.endsWith('.vue') ? source.slice(Math.max(source.indexOf('<style'), 0)) : source
}

// The launcher is dark only; the light theme's #ffffff surface is not a launcher palette colour.
const darkTokens = fs.readFileSync(TOKENS, 'utf8').split('[data-theme="light"]')[0]
const tokenColours = new Set(
  [...darkTokens.matchAll(/:\s*#([0-9a-f]{6});/gi)].map((m) => m[1].toLowerCase())
)

const toHex = (r, g, b) => [r, g, b].map((n) => Number(n).toString(16).padStart(2, '0')).join('')

describe('renderer design tokens', () => {
  it('loads the shared tokens before any other stylesheet', () => {
    const main = fs.readFileSync(path.join(RENDERER, 'main.js'), 'utf8')
    const imports = [...main.matchAll(/^import '(\.\/assets\/[^']+\.css)'/gm)].map((m) => m[1])

    expect(imports[0]).toBe('./assets/tokens.css')
  })

  it('references palette colours through tokens instead of hard-coded values', () => {
    const offenders = styleFiles(RENDERER).flatMap((file) => {
      const css = styleOf(file)
      const hexes = [...css.matchAll(/#([0-9a-f]{6})(?:[0-9a-f]{2})?(?![0-9a-f])/gi)].map((m) =>
        m[1].toLowerCase()
      )
      const rgbs = [...css.matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)].map((m) =>
        toHex(m[1], m[2], m[3])
      )
      return [...hexes, ...rgbs]
        .filter((colour) => tokenColours.has(colour))
        .map((colour) => `${path.relative(RENDERER, file)}: #${colour}`)
    })

    expect(offenders).toEqual([])
  })
})
