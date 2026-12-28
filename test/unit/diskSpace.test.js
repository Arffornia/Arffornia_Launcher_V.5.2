import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  fullInstallGb,
  isDiskFull,
  missingDiskGb,
  writeFailureMessageKey
} from '../../src/main/diskSpace'

const GB = 1024 ** 3
let dir
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-disk-'))
})
afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

const free = (gb) => ({ statfs: () => ({ bavail: gb * 1024, bsize: 1024 ** 2 }) })

describe('missingDiskGb', () => {
  it('asks for nothing when the whole install fits', () => {
    expect(missingDiskGb([dir], free(3))).toBe(0)
  })

  it('rounds up what is missing', () => {
    expect(missingDiskGb([dir], free(1.5))).toBe(2)
  })

  it('counts what an interrupted install already downloaded', () => {
    fs.mkdirSync(path.join(dir, 'mods'))
    fs.writeFileSync(path.join(dir, 'mods', 'a.jar'), Buffer.alloc(1024 ** 2))

    expect(missingDiskGb([dir], { ...free(1), neededGb: 1 + 1024 ** 2 / GB })).toBe(0)
  })

  it('lets the small pack in where the full one does not fit', () => {
    const missing = (pack) => missingDiskGb([dir], { ...free(2.5), neededGb: fullInstallGb(pack) })

    expect([missing('demo-launcher'), missing('launcher')]).toEqual([0, 1])
  })

  it('counts a pack of unknown size as the biggest one', () => {
    expect([fullInstallGb('next-launcher'), fullInstallGb(null)]).toEqual([
      fullInstallGb('launcher'),
      fullInstallGb('launcher')
    ])
  })

  it('lets the install go on when the free space cannot be read', () => {
    expect(missingDiskGb([path.join(dir, 'missing')])).toBe(0)
  })
})

describe('isDiskFull', () => {
  it('finds the error in a chain of causes and in a plain message', () => {
    const cause = Object.assign(new Error('write'), { code: 'ENOSPC' })

    expect(isDiskFull(new Error('Could not download', { cause }))).toBe(true)
    expect(isDiskFull('ENOSPC: no space left on device, write')).toBe(true)
  })

  it('ignores other errors', () => {
    expect(isDiskFull(new Error('read ECONNRESET'))).toBe(false)
    expect(isDiskFull(null)).toBe(false)
  })
})

describe('writeFailureMessageKey', () => {
  it.each([
    ['a full disk', { code: 'ENOSPC', message: 'write' }, 'notifications.disk_full'],
    [
      'a refused folder',
      "Error: EACCES: permission denied, open '/game/mods/a.jar'",
      'notifications.folder_not_writable'
    ],
    [
      'a file held by another program',
      new Error('Could not download x', { cause: { code: 'EBUSY', message: 'rename' } }),
      'notifications.folder_not_writable'
    ],
    [
      'a connection stopped by a firewall',
      { code: 'EACCES', message: 'connect EACCES 1.2.3.4:443' },
      null
    ],
    ['a damaged download', new Error('Hash mismatch'), null]
  ])('explains %s', (_what, error, expected) => {
    expect(writeFailureMessageKey(error)).toBe(expected)
  })
})
