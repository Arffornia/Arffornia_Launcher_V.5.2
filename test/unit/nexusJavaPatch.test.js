// patches/@arffornia+nexus_java+1.0.5.patch: the fixes merged in Arffornia/Nexus_Java after 1.0.5
// (and its PR #29), until a release carries them. Delete the patch and this file with that update.
import crypto from 'crypto'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { createRequire } from 'module'
import { PassThrough } from 'stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const require = createRequire(import.meta.url)
const {
  ArchType,
  AzulApiRequest,
  JavaType,
  JavaVersionInfo,
  NexusJava,
  OsType
} = require('@arffornia/nexus_java')
const axios = require('axios').default ?? require('axios')

const ARCHIVE_URL = 'https://cdn.azul.com/zulu/bin/zulu21-jre-linux_x64.tar.gz'
const javaFor = (os) => new JavaVersionInfo('21', JavaType.JRE, os, ArchType.X64, false)

let root
let archive

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia java '))
  archive = new PassThrough()
  vi.spyOn(axios, 'get').mockImplementation(async (url) =>
    url === ARCHIVE_URL
      ? { status: 200, data: archive }
      : {
          status: 200,
          data: [
            {
              name: 'zulu21-jre-linux_x64.tar.gz',
              download_url: ARCHIVE_URL,
              sha256_hash: crypto.createHash('sha256').update('the archive').digest('hex')
            }
          ]
        }
  )
})

afterEach(() => {
  vi.restoreAllMocks()
  fs.rmSync(root, { recursive: true, force: true })
})

describe('Java download', () => {
  it('fails, instead of waiting forever, when the connection is cut', async () => {
    const install = new NexusJava(root, javaFor(OsType.LINUX), null, true).downloadAndExtract()
    archive.on('error', () => {})
    archive.write('the arc')
    setTimeout(
      () => archive.destroy(Object.assign(new Error('read ECONNRESET'), { code: 'ECONNRESET' })),
      50
    )

    await expect(install).rejects.toMatchObject({ code: 'ECONNRESET' })
  })

  it('fails when the connection freezes without closing', async () => {
    NexusJava.downloadIdleTimeoutMs = 50
    const install = new NexusJava(root, javaFor(OsType.LINUX), null, true).downloadAndExtract()
    archive.write('the arc')

    await expect(install).rejects.toMatchObject({ code: 'ETIMEDOUT' })
  })

  it('refuses an archive that does not match the published checksum', async () => {
    const install = new NexusJava(root, javaFor(OsType.LINUX), null, true).downloadAndExtract()
    archive.end('something else')

    await expect(install).rejects.toThrow(/Checksum mismatch/)
  })

  it('asks for a glibc build on Linux', async () => {
    const request = await AzulApiRequest.build(javaFor(OsType.LINUX))

    expect(new URL(request.getRequestUrl()).searchParams.get('os')).toBe('linux-glibc')
  })
})

describe('Java location', () => {
  it('finds java inside the macOS bundle', () => {
    const java = new NexusJava(root, javaFor(OsType.MACOS), null, true)

    expect(java.getJavaPath()).toBe(path.join(root, 'java_21', 'Contents', 'Home', 'bin', 'java'))
  })

  it.skipIf(process.platform === 'win32')(
    'recognises an installed Java when the user folder has a space',
    () => {
      const bin = path.join(root, 'java_21', 'bin')
      fs.mkdirSync(bin, { recursive: true })
      fs.writeFileSync(path.join(bin, 'java'), '#!/bin/sh\necho "(build 21.0.13+1-LTS)"\n', {
        mode: 0o755
      })

      expect(new NexusJava(root, javaFor(OsType.LINUX), null, true).isJavaInstalled()).toBe(true)
    }
  )
})
