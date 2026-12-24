// A colour that depends on the theme has a name in assets/site/theme.css (the website's palette, copied by
// tools/sync-site-theme.sh) or assets/launcher-theme.css (the launcher's own parts), with a value for both themes.
import { describe, expect, it } from 'vitest'
import fs from 'fs'
import path from 'path'

const RENDERER = path.resolve(__dirname, '../../../src/renderer/src')
const LAUNCHER_THEME = path.join(RENDERER, 'assets/launcher-theme.css')
const THEME_FILES = [
  path.join(RENDERER, 'assets/tokens.css'),
  path.join(RENDERER, 'assets/site/theme.css'),
  LAUNCHER_THEME
]
const VENDOR = path.join(RENDERER, 'vendor')
// Rules that swap a picture, not a colour.
const PICTURE_SWITCHES = /\.ui-theme|\.home-tree__/

const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '')

function styleFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return full === VENDOR ? [] : styleFiles(full)
    return /\.css$/.test(entry.name) && !THEME_FILES.includes(full) ? [full] : []
  })
}

describe('theme colours', () => {
  it('are set in the theme files only', () => {
    const offenders = styleFiles(RENDERER).flatMap((file) =>
      withoutComments(fs.readFileSync(file, 'utf8'))
        .split('\n')
        .filter((line) => /\[data-theme=/.test(line) && !PICTURE_SWITCHES.test(line))
        .map((line) => `${path.relative(RENDERER, file)}: ${line.trim()}`)
    )

    expect(offenders).toEqual([])
  })

  it('have a value in the light theme for every launcher colour of the dark theme', () => {
    const [dark, light] = withoutComments(fs.readFileSync(LAUNCHER_THEME, 'utf8'))
      .split(/\n\[data-theme='light'\]/)
      .map((block) => [...block.matchAll(/^ {2}(--[\w-]+):/gm)].map((match) => match[1]))

    expect(dark.length).toBeGreaterThan(10)
    expect(light).toEqual(dark)
  })

  it('keep the tilted line of the home page readable on its strip of paper', () => {
    const light = fs.readFileSync(LAUNCHER_THEME, 'utf8').split("[data-theme='light']")[1]
    const luminance = (name) => {
      const hex = light.match(new RegExp(`${name}: #([0-9a-f]{6});`))[1]
      const [r, g, b] = [0, 2, 4]
        .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }

    const ratio = (luminance('--lf-splash-paper') + 0.05) / (luminance('--lf-splash') + 0.05)

    expect(ratio).toBeGreaterThanOrEqual(4.5)
  })
})
