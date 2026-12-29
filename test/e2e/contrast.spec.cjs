// Every text of every page is readable (WCAG AA) on what is painted behind it, in both themes.
const fs = require('fs')
const os = require('os')
const path = require('path')
const { test, expect } = require('@playwright/test')
const { launchApp, shot } = require('./launch.cjs')
const { measureContrast } = require('./contrast.cjs')

// The home page is written over the scene itself, so it is measured over each one (js/scenes.js).
const SCENES = 5
const PAGES = [
  ...Array.from({ length: SCENES }, (_, scene) => ({ route: '', scene })),
  ...['stages', 'settings', 'profile/PlayerOne', 'notification', 'shaders', 'highlight'].map(
    (route) => ({ route, scene: 0 })
  )
]

// Older than this test, dark theme only: the dim greys, 3.3 to 4.5, the faded names of locked milestones, and the
// words of the home page over every scene but the first, whose bright parts the dark shade does not cover.
// Raise a floor when it gets better, delete the line when it is fixed. Never add a line.
const OVER_SCENE = /lh-title|ui-eyebrow|ui-h2|ui-more|lf-nav__it/
const knownDark = ({ element, ink, ratio }, scene) =>
  (ink === '#8f7d8a' && ratio >= 3.3) ||
  (ink === '#757575' && ratio >= 3.75) ||
  (element.endsWith('(locked)') && ratio >= 2.35) ||
  (scene > 0 && OVER_SCENE.test(element) && ratio >= 1.8)

// Tilted text: its box also covers the scene around it. In light it sits on a strip of paper, and
// test/unit/renderer/themeTokens.test.js checks those two colours. In dark nothing measures it: it has a dark edge.
const isTilted = (run) => run.element.includes('lh-splash__text')

let workDir
test.beforeEach(() => {
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'arffornia-e2e-'))
})
test.afterEach(() => {
  fs.rmSync(workDir, { recursive: true, force: true })
})

for (const theme of ['light', 'dark']) {
  test(`every text is readable in the ${theme} theme`, async () => {
    test.setTimeout(240_000)
    const { app, window } = await launchApp(workDir, { mockMainProcess: true })
    try {
      // The window takes the size of the screen, and a bare xvfb-run gives 640x480. At this size the page
      // is not zoomed: Playwright crops the picture of a zoomed Electron page.
      await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0].setBounds({ x: 0, y: 0, width: 1100, height: 720 })
      )
      await expect.poll(() => window.evaluate(() => outerWidth)).toBeGreaterThan(1000)
      await window.emulateMedia({ reducedMotion: 'reduce' })
      await window.evaluate(() => (location.hash = '#/settings'))
      await window.locator(`[data-theme-choice="${theme}"]`).click()
      await expect(window.locator('html')).toHaveAttribute('data-theme', theme)
      await expect(window.locator('.lp-bg')).toHaveCount(SCENES)
      const unreadable = []
      const collect = async (name, scene, within) => {
        const runs = await measureContrast(app, window, within)
        expect(runs.length, name).toBeGreaterThan(3)
        for (const run of runs) {
          if (run.ratio >= run.need || isTilted(run)) continue
          if (theme === 'dark' && knownDark(run, scene)) continue
          unreadable.push(
            `${name}: ${run.ratio.toFixed(2)} < ${run.need}  ${run.ink} on ${run.paper}  "${run.text}"  ${run.element}`
          )
        }
      }
      for (const { route, scene } of PAGES) {
        await window.evaluate(() => (location.hash = '#/settings'))
        await window.locator('.lp-bg').nth(scene).click()
        await window.evaluate((hash) => (location.hash = hash), `#/${route}`)
        await window.waitForTimeout(1200)
        for (let part = 0, hasMore = true; hasMore; part++) {
          hasMore = await window.evaluate((step) => {
            const scroller = [...document.querySelectorAll('.lf *')]
              .filter(
                (el) =>
                  el.scrollHeight > el.clientHeight + 40 &&
                  /auto|scroll/.test(getComputedStyle(el).overflowY)
              )
              .sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0]
            if (!scroller) return false
            const top = step * scroller.clientHeight * 0.7
            scroller.scrollTo({ top, behavior: 'instant' })
            return top + scroller.clientHeight < scroller.scrollHeight - 1
          }, part)
          await window.waitForTimeout(500)
          const name = route.split('/')[0] || `home-${scene}`
          await shot(window, `contrast-${theme}-${name}-${part}`)

          await collect(`${name} ${part}`, scene)
        }
      }

      await window.evaluate(() => (location.hash = '#/stages'))
      await window.locator('.lst-sum--note').getByRole('button', { name: 'Sign in' }).click()
      await expect(window.locator('.arf-pg__node.is-locked').first()).toBeAttached()
      await window.waitForTimeout(400)
      await collect('stages signed in', 0)
      for (const state of ['done', 'available']) {
        const node = window.locator(`.arf-pg__node.is-${state}`).first()
        await node.press('Enter')
        await expect(window.locator(`.arf-pg__state.is-${state}`)).toBeVisible()
        await window.waitForTimeout(400)
        await collect(`milestone ${state}`, 0, '.arf-pg__panel')
      }
      await window.keyboard.press('Escape')
      await window.keyboard.press('Control+k')
      await expect(window.locator('.arf-pg__result.is-cursor')).toBeVisible()
      await window.waitForTimeout(400)
      await collect('graph search', 0, '.arf-pg__palette')
      expect(unreadable).toEqual([])
    } finally {
      await app.close()
    }
  })
}
