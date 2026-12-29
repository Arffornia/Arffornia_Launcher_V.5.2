// The Paliers page draws the website's progression viewer natively (vendor/progression-graph) from
// the mocked model and state of fixtures.cjs; Microsoft login is faked by mainProcessMocks.cjs.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test, expect } = require('@playwright/test')
const { launchApp, shot } = require('./launch.cjs')

let workDir
test.beforeEach(() => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-e2e-'))
})
test.afterEach(() => {
  fs.rmSync(workDir, { recursive: true, force: true })
})

test('shows the whole tree signed out, then the player state once signed in', async () => {
  const { app, window, errors, unexpected } = await launchApp(workDir, { mockMainProcess: true })
  try {
    await window.locator('nav a[href="#/stages"]').click()
    await expect(window.locator('.lst-view')).toHaveAttribute('data-state', 'ready')
    await expect(window.locator('.arf-pg__node')).toHaveCount(4)
    await shot(window, 'stages-signed-out')

    await window.locator('.lst-sum--note').getByRole('button', { name: 'Sign in' }).click()

    await expect(window.locator('.lst-sum__line')).toContainText('Stage 1')
    await expect(window.locator('.lst-sum__line')).toContainText('1 / 3 goals')
    await expect(window.locator('.arf-pg__node.is-done')).toHaveCount(1)
    await shot(window, 'stages')
    expect(errors).toEqual([])
    expect(unexpected).toEqual([])
  } finally {
    await app.close()
  }
})

test('the next-up drawer flies to a milestone, and Escape closes its panel without leaving', async () => {
  const { app, window } = await launchApp(workDir, { mockMainProcess: true })
  try {
    await window.locator('nav a[href="#/stages"]').click()
    await window.locator('.lst-sum--note').getByRole('button', { name: 'Sign in' }).click()

    await window.getByRole('button', { name: 'Next up · 2' }).click()
    await window
      .locator('.lst-drawer')
      .getByRole('button', { name: /First machine/ })
      .click()

    const panel = window.locator('.arf-pg__panel')
    await expect(panel).toBeVisible()
    await expect(panel).toContainText('First machine')
    await expect(window.locator('.lst-drawer')).not.toHaveClass(/is-open/)
    await window.locator('.arf-pg__close').focus()
    await window.keyboard.press('Escape')
    await expect(panel).toBeHidden()
    await expect(window).toHaveURL(/#\/stages$/)
  } finally {
    await app.close()
  }
})

test('names each mod beside the tree, and Escape removes a filter without leaving the page', async () => {
  const { app, window } = await launchApp(workDir, { mockMainProcess: true })
  try {
    await window.locator('nav a[href="#/stages"]').click()
    await expect(window.locator('.lst-view')).toHaveAttribute('data-state', 'ready')
    await expect(window.locator('.arf-pg__name:visible').first()).toBeVisible()

    await window.locator('.arf-pg__mods').click()
    await window.locator('.arf-pg__menu .arf-pg__chip').first().click()
    await window.keyboard.press('Escape')
    const filter = window.locator('.arf-pg__filter')
    await expect(filter).toBeVisible()
    await shot(window, 'stages-filter')

    await window.keyboard.press('Escape')

    await expect(filter).toBeHidden()
    await expect(window).toHaveURL(/#\/stages$/)

    await window.keyboard.press('Escape')

    await expect(window).not.toHaveURL(/#\/stages$/)
  } finally {
    await app.close()
  }
})

test('the next-up drawer leaves the button that removes the filter free', async () => {
  const { app, window } = await launchApp(workDir, { mockMainProcess: true })
  try {
    await window.locator('nav a[href="#/stages"]').click()
    await window.locator('.lst-sum--note').getByRole('button', { name: 'Sign in' }).click()
    await window.locator('.arf-pg__mods').click()
    await window.locator('.arf-pg__menu .arf-pg__chip').first().click()
    await window.keyboard.press('Escape')
    await window.getByRole('button', { name: /^Next up/ }).click()
    await expect(window.locator('.lst-drawer')).toHaveClass(/is-open/)
    await shot(window, 'stages-filter-drawer')

    await window.locator('.arf-pg__filter-clear').click()

    await expect(window.locator('.arf-pg__filter')).toBeHidden()
  } finally {
    await app.close()
  }
})

test('offers a retry when the website is down', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    await window.route(/\/api\/progression\/model$/, (route) => route.fulfill({ status: 503 }))
    await window.locator('nav a[href="#/stages"]').click()

    await expect(window.locator('.lst-view')).toHaveAttribute('data-state', 'error')
    await expect(window.getByRole('button', { name: 'Try again' })).toBeVisible()
    await shot(window, 'stages-error')
  } finally {
    await app.close()
  }
})
