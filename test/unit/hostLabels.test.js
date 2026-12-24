import { describe, expect, it } from 'vitest'
import en from '../../src/renderer/src/i18n/locales/en.json'
import fr from '../../src/renderer/src/i18n/locales/fr.json'
import { hostLabelKey } from '../../src/shared/hostLabels'

describe('hostLabelKey', () => {
  it.each([
    ['api.azul.com', 'hosts.java'],
    ['arffornia.com', 'hosts.website'],
    ['staging.arffornia.com', 'hosts.website'],
    ['login.live.com', 'hosts.microsoft'],
    ['sessionserver.mojang.com', 'hosts.minecraft'],
    ['maven.neoforged.net', 'hosts.mod_loader'],
    ['raw.githubusercontent.com', 'hosts.mods'],
    ['mediafilez.forgecdn.net', 'hosts.mods'],
    ['cdn.modrinth.com', 'hosts.mods'],
    ['api.modrinth.com', 'hosts.shaders'],
    ['api.mcstatus.io', 'hosts.status']
  ])('names %s as %s', (host, key) => {
    expect(hostLabelKey(host)).toBe(key)
  })

  it.each([['evilarffornia.com'], ['cdn.example.org'], [''], [null], [undefined]])(
    'falls back to a generic name for %s',
    (host) => {
      expect(hostLabelKey(host)).toBe('hosts.unknown')
    }
  )

  it('has an English and a French name for every label', () => {
    const hosts = ['api.azul.com', 'arffornia.com', 'login.live.com', 'mojang.com', 'neoforged.net']
    hosts.push('github.com', 'modrinth.com', 'mcstatus.io', 'minotar.net', 'mineskin.eu', 'x.org')
    expect(Object.keys(en.hosts).sort()).toEqual(Object.keys(fr.hosts).sort())
    for (const host of hosts) {
      const name = hostLabelKey(host).split('.')[1]
      expect(en.hosts[name], `${host} in en`).toBeTruthy()
      expect(fr.hosts[name], `${host} in fr`).toBeTruthy()
    }
  })
})
