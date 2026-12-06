// The Profile page shows the blocks of the website profile, from GET /api/profile/{name}/overview.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test, expect } = require('@playwright/test')
const { launchApp, shot } = require('./launch.cjs')
const { profileOverview } = require('./fixtures.cjs')

const OVERVIEW = /arffornia\.com\/api\/profile\/PlayerOne\/overview$/
const cors = { 'access-control-allow-origin': '*' }

let workDir
test.beforeEach(() => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-e2e-'))
})
test.afterEach(() => {
  fs.rmSync(workDir, { recursive: true, force: true })
})

const openProfile = (window, name = 'PlayerOne') =>
  window.evaluate((player) => (location.hash = `#/profile/${player}`), name)

const answer = (route, status, body) =>
  route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
    headers: cors
  })

test('a player profile shows every block of the website profile', async () => {
  const { app, window, errors } = await launchApp(workDir, { mockMainProcess: true })
  try {
    await openProfile(window)
    const page = window.locator('.lpf[data-profile-state="ready"]')
    await expect(page.locator('[data-profile-name]')).toHaveText('PlayerOne')
    await expect(page.locator('[data-profile-tags] .ui-tag')).toHaveText([
      'Player',
      'Admin',
      'Stage 2',
      'Team',
      'Online'
    ])
    await expect(page.locator('[data-profile-facts] dd').first()).toHaveText('The Builders')
    await expect(page.locator('[data-profile-showcase] .badge')).toHaveCount(2)
    await expect(page.locator('.profile-tiles .ui-tile__value')).toHaveText(['3', '9', '2', '2'])
    await expect(page.locator('[data-streak-week] .profile-day')).toHaveCount(7)
    await expect(page.locator('.profile-day--done')).toHaveCount(3)
    await expect(page.locator('.profile-heat__week')).toHaveCount(26)
    await expect(page.locator('[data-profile-module] .ui-meter')).toHaveCount(2)
    await expect(page.locator('[data-profile-next] [data-milestone]')).toHaveCount(2)
    await expect(page.locator('.profile-mil__tgt')).toHaveText('Targeted')
    await expect(page.locator('[data-profile-recent] li')).toHaveText([
      /Completed First power/,
      /Delivered 64 Gold Ingot/,
      /Opened stage 2/
    ])
    await expect(page.locator('[data-badge-summary] .profile-badge-sum__list li')).toHaveCount(2)
    await expect(page.locator('[data-badge-list] .badge-card')).toHaveCount(5)
    await expect(page.locator('.badge-card .badge__q')).toHaveCount(1)
    await shot(window, 'profile-ready')

    await page.locator('[data-badge-filter="factory"]').click()
    await expect(page.locator('[data-badge-list] .badge-card')).toHaveCount(2)
    await page.locator('[data-badge-sort]').selectOption('rarity')
    await page.locator('[data-badge-filter=""]').click()
    await expect(page.locator('[data-badge-list] .badge-card').first()).toHaveAttribute(
      'data-badge',
      'arffornia:furnace'
    )

    await page.locator('[data-profile-website]').click()
    await page.locator('.profile-tabs a', { hasText: 'Statistics' }).click()
    await expect
      .poll(() => app.evaluate(() => globalThis.e2eOpenedExternal))
      .toEqual([
        'https://arffornia.com/profile/PlayerOne',
        'https://arffornia.com/progression/PlayerOne/stats'
      ])
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})

test('a private progression and private badges show what the website shows', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    await window.route(OVERVIEW, (route) =>
      answer(route, 200, {
        ...profileOverview,
        progress_visible: false,
        presence_visible: false,
        online: false,
        last_seen: null,
        stage: null,
        objective: null,
        heatmap: null,
        module: null,
        next: [],
        recent: [],
        badges: { private: true, rarity_min_eligible: 30 }
      })
    )
    await openProfile(window)
    const page = window.locator('.lpf[data-profile-state="ready"]')
    await expect(page.locator('[data-profile-next] .profile-empty')).toHaveText(
      'This progression is private.'
    )
    await expect(page.locator('[data-profile-recent] .profile-empty')).toHaveText(
      'This progression is private.'
    )
    await expect(page.locator('.profile-heat')).toHaveCount(0)
    await expect(page.locator('[data-profile-online]')).toHaveCount(0)
    await expect(page.locator('[data-profile-progression]')).toHaveCount(0)
    await expect(page.locator('[data-badge-wall] .profile-empty')).toHaveText(
      'This player keeps their badges private.'
    )
    await shot(window, 'profile-private')
  } finally {
    await app.close()
  }
})

test('a failed load offers a retry that recovers', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    let calls = 0
    await window.route(OVERVIEW, (route) =>
      ++calls === 1 ? answer(route, 500, { message: 'Server Error' }) : route.fallback()
    )
    await openProfile(window)
    const error = window.locator('[data-profile-error="error"]')
    await expect(error).toBeVisible()
    await shot(window, 'profile-error')
    await error.getByRole('button').click()
    await expect(window.locator('.lpf[data-profile-state="ready"]')).toBeVisible()
  } finally {
    await app.close()
  }
})

test('an unknown player and a signed-out visitor get a clear message', async () => {
  const { app, window } = await launchApp(workDir)
  try {
    await window.route(/arffornia\.com\/api\/profile\/Nobody\/overview$/, (route) =>
      answer(route, 404, { error: 'Player not found' })
    )
    await openProfile(window, 'Nobody')
    await expect(window.locator('[data-profile-error="not_found"]')).toBeVisible()
    await shot(window, 'profile-not-found')

    await window.evaluate(() => (location.hash = '#/profile'))
    await expect(window.locator('.lpf[data-profile-state="signed_out"] .ui-empty')).toHaveText(
      /Log in to see your profile/
    )
    await shot(window, 'profile-signed-out')
  } finally {
    await app.close()
  }
})

test('your own profile links to the Stages page and to the privacy settings', async () => {
  process.env.E2E_PLAYER_NAME = 'PlayerOne'
  const { app, window } = await launchApp(workDir, { mockMainProcess: true })
  try {
    await window.locator('a.lf-nav__it[aria-label="Log in"]').click()
    await window.locator('nav a[href="#/profile/PlayerOne"]').click()
    const page = window.locator('.lpf[data-profile-state="ready"]')
    await expect(page.locator('.profile-privacy')).toBeVisible()
    await expect(page.locator('[data-profile-progression]')).toHaveText('My progression')
    await page.locator('.profile-privacy button').click()
    await expect
      .poll(() => app.evaluate(() => globalThis.e2eOpenedExternal))
      .toEqual(['https://arffornia.com/profile/PlayerOne#privacy'])
    await shot(window, 'profile-own')
    await page.locator('[data-profile-progression]').click()
    await expect(window).toHaveURL(/#\/stages$/)
  } finally {
    delete process.env.E2E_PLAYER_NAME
    await app.close()
  }
})
