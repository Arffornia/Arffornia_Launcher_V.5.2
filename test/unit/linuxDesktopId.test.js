// On Wayland the compositor finds the taskbar icon by matching the window's app_id (Electron takes
// it from package.json desktopName) to a .desktop file of the same name, installed by nix/*.nix.
import { describe, expect, it } from 'vitest'
import { createRequire } from 'module'
import { existsSync, readFileSync } from 'fs'
import { resolve } from 'path'

const require = createRequire(import.meta.url)
const pkg = require('../../package.json')
const root = resolve(__dirname, '../..')

describe('Linux desktop id of the prod launcher', () => {
  it('uses the desktop entry name of the Nix package as its app_id', () => {
    const nix = readFileSync(resolve(root, 'nix/package.nix'), 'utf8')

    expect(nix).toContain('pname = "arffornia-launcher";')
    expect(pkg.desktopName).toBe('arffornia-launcher.desktop')
  })

  it('names the AppImage desktop entry and window class after the same id', () => {
    expect(pkg.build.linux.executableName).toBe('arffornia-launcher')
    expect(pkg.build.linux.desktop.entry.StartupWMClass).toBe('arffornia-launcher')
  })

  it('packages the window icons that the main process loads', () => {
    for (const icon of [
      'resources/img/Crafting_Table.png',
      'resources/img/beta/Crafting_Table.png'
    ]) {
      expect(pkg.build.files).toContain(icon)
      expect(existsSync(resolve(root, icon))).toBe(true)
    }
  })
})
