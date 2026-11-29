import { describe, expect, it } from 'vitest'

import { lockUrlFor, splitModList } from '../../src/main/modLock'

const SHA1 = 'a'.repeat(40)
const entry = (name, extra = {}) => ({
  path: `mods/${name}`,
  url: `https://edge.forgecdn.net/files/1/2/${name}`,
  hashType: 'sha1',
  hash: SHA1,
  size: 1,
  ...extra
})
const modList = () => ({
  mods: {
    curseforge: [
      { displayName: 'AE2', projectId: 1, fileId: 2 },
      { displayName: 'New', projectId: 3, fileId: 4 }
    ],
    modrinth: [{ displayName: 'CC', versionId: 'v1' }],
    'github-releases': [
      {
        displayName: 'Arffornia',
        owner: 'Arffornia',
        repoName: 'Arffornia_Mods',
        tag: 'latest',
        assetName: 'arffornia.jar'
      }
    ]
  }
})
const lock = (files) => ({ schema: 1, files })

describe('lockUrlFor', () => {
  it('puts the lock next to the mod list', () => {
    expect(lockUrlFor('https://staging.arffornia.com/pack/config/launcher/modList.json')).toBe(
      'https://staging.arffornia.com/pack/config/launcher/modList.lock.json'
    )
  })
})

describe('splitModList', () => {
  it('leaves only entries missing from the lock for the live lookup', () => {
    const { locked, remaining } = splitModList(
      modList(),
      lock({ 'curseforge:1:2': entry('ae2.jar'), 'modrinth:v1': entry('cc.jar') })
    )

    expect([locked.length, remaining.mods.curseforge.map((m) => m.displayName)]).toEqual([
      2,
      ['New']
    ])
  })

  it('always resolves GitHub releases live', () => {
    const { remaining } = splitModList(modList(), lock({}))

    expect(remaining.mods['github-releases']).toHaveLength(1)
  })

  it('ignores a lock with another schema', () => {
    const { locked } = splitModList(modList(), {
      schema: 2,
      files: { 'curseforge:1:2': entry('ae2.jar') }
    })

    expect(locked).toHaveLength(0)
  })

  it.each([
    ['a path outside mods/', { path: '../evil.jar' }],
    ['a nested path', { path: 'mods/a/b.jar' }],
    ['a dot-dot file name', { path: 'mods/..' }],
    ['a plain http URL', { url: 'http://edge.forgecdn.net/x.jar' }],
    ['an unknown hash type', { hashType: 'sha256' }],
    ['a hash of the wrong length', { hash: 'abc' }]
  ])('treats an entry with %s as missing', (_name, extra) => {
    const { locked } = splitModList(modList(), lock({ 'curseforge:1:2': entry('ae2.jar', extra) }))

    expect(locked).toHaveLength(0)
  })
})
