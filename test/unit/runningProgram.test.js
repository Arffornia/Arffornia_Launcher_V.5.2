import { spawn } from 'child_process'
import { once } from 'events'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { isProgramRunning } from '../../src/main/runningProgram'

let dir
let program

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-running-'))
  program = path.join(dir, path.basename(process.execPath))
  fs.copyFileSync(process.execPath, program)
  fs.chmodSync(program, 0o755)
})

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true })
})

describe('isProgramRunning', () => {
  it.skipIf(process.platform === 'darwin')('is true only while the program runs', async () => {
    const child = spawn(program, ['-e', 'console.log("up"); setInterval(() => {}, 1000)'])
    await once(child.stdout, 'data')

    const whileRunning = isProgramRunning(program)
    child.kill()
    await once(child, 'exit')

    expect(whileRunning).toBe(true)
    // The system frees the file a few milliseconds after it reports the exit.
    await expect.poll(() => isProgramRunning(program)).toBe(false)
  })

  it('is false when the program is not installed', () => {
    expect(isProgramRunning(path.join(dir, 'missing'))).toBe(false)
  })
})
