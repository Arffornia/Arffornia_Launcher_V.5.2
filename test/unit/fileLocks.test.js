import { describe, expect, it, vi } from 'vitest'
import { retryLockedRenames } from '../../src/main/fileLocks'

const locked = (code) => Object.assign(new Error(`${code}: operation not permitted`), { code })

function fakeFs(failures, code = 'EPERM') {
  let calls = 0
  const rename = () => {
    if (calls++ < failures) throw locked(code)
    return 'renamed'
  }
  return { renameSync: vi.fn(rename), promises: { rename: vi.fn(async () => rename()) } }
}

describe('retryLockedRenames', () => {
  it.each(['EPERM', 'EACCES', 'EBUSY'])(
    'waits for a file an antivirus holds (%s)',
    async (code) => {
      const sync = fakeFs(2, code)
      const async = fakeFs(2, code)
      retryLockedRenames(sync, { platform: 'win32' })
      retryLockedRenames(async, { platform: 'win32' })

      expect(sync.renameSync('a', 'b')).toBe('renamed')
      await expect(async.promises.rename('a', 'b')).resolves.toBe('renamed')
    }
  )

  it('gives up with the original error when the file stays held', async () => {
    const fs = fakeFs(Infinity)
    retryLockedRenames(fs, { platform: 'win32', timeoutMs: 150 })

    expect(() => fs.renameSync('a', 'b')).toThrow('EPERM')
    await expect(fs.promises.rename('a', 'b')).rejects.toThrow('EPERM')
  })

  it('does not retry an error that waiting cannot fix', () => {
    const fs = fakeFs(1, 'ENOENT')
    retryLockedRenames(fs, { platform: 'win32' })

    expect(() => fs.renameSync('a', 'b')).toThrow('ENOENT')
  })

  it('leaves the other systems alone', () => {
    const fs = fakeFs(0)
    const { renameSync } = fs
    retryLockedRenames(fs, { platform: 'linux' })

    expect(fs.renameSync).toBe(renameSync)
  })
})
