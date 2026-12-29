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

test('mod names are part of the tree: same place and size beside their first goal at any zoom, and off screen with it', async () => {
  const { app, window } = await launchApp(workDir, { mockMainProcess: true })
  try {
    await window.locator('nav a[href="#/stages"]').click()
    await expect(window.locator('.lst-view')).toHaveAttribute('data-state', 'ready')
    await expect(window.locator('.arf-pg__name[data-graph="tutorial"]')).toHaveText('Tutorial')
    const canvas = await window.locator('.arf-pg__canvas').boundingBox()
    const read = async () => {
      const name = await window.locator('.arf-pg__name[data-graph="tutorial"]').boundingBox()
      const tile = await window
        .locator('.arf-pg__node[data-key="first_power"] .arf-pg__tile')
        .boundingBox()
      return {
        right: name.x + name.width,
        left: name.x,
        tileRight: tile.x + tile.width,
        gap: (tile.x - name.x - name.width) / tile.width,
        size: name.height / tile.width,
        tile: tile.width
      }
    }
    const opened = await read()
    expect(opened.left).toBeGreaterThanOrEqual(canvas.x)

    await window.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
    await window.mouse.wheel(0, 500)
    const zoomedOut = await read()
    await shot(window, 'stages-zoomed-out')
    await window.mouse.wheel(0, -900)
    const zoomedIn = await read()

    expect(zoomedOut.tile).toBeLessThan(opened.tile)
    expect(zoomedIn.tile).toBeGreaterThan(opened.tile)
    for (const view of [zoomedOut, zoomedIn]) {
      expect(view.gap).toBeCloseTo(opened.gap, 1)
      expect(view.size).toBeCloseTo(opened.size, 1)
    }

    const from = canvas.x + canvas.width - 40
    const y = canvas.y + canvas.height / 2
    await window.mouse.move(from, y)
    await window.mouse.down()
    await window.mouse.move(from - (zoomedIn.tileRight + 20 - canvas.x), y, { steps: 5 })
    await window.mouse.up()
    const panned = await read()
    await shot(window, 'stages-panned')

    expect(panned.tileRight).toBeLessThan(canvas.x)
    expect(panned.right).toBeLessThan(canvas.x)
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
