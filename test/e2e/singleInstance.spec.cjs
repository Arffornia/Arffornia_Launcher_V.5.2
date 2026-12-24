// A second start of the launcher (second double-click, or a click while the game runs) must bring
// the open window back instead of opening a second launcher on the same game folder.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { spawn } = require('child_process')
const { test, expect } = require('@playwright/test')
const { APP_DIR, launchApp } = require('./launch.cjs')

test('a second start exits and brings the open launcher to the front', async () => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-e2e-'))
  const { app } = await launchApp(workDir)
  try {
    // Recorded instead of read from the window: Xvfb has no window manager to focus or minimize it.
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].focus = () => (globalThis.e2eBroughtToFront = true)
    })

    const second = spawn(
      require('electron'),
      ['--no-sandbox', `--user-data-dir=${path.join(workDir, 'electron')}`, APP_DIR],
      { cwd: workDir, env: { ...process.env, XDG_DATA_HOME: workDir, LOCALAPPDATA: workDir } }
    )
    const exitCode = await new Promise((resolve) => second.on('exit', resolve))

    expect(exitCode).toBe(0)
    await expect.poll(() => app.evaluate(() => globalThis.e2eBroughtToFront)).toBe(true)
  } finally {
    await app.close()
    fs.rmSync(workDir, { recursive: true, force: true })
  }
})
