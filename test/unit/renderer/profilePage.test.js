// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { profileOverview } from '../../e2e/fixtures.cjs'

const api = vi.hoisted(() => ({ overview: vi.fn() }))
vi.mock('../../../src/renderer/src/js/arfforniaApi', () => ({
  NotFoundError: class NotFoundError extends Error {},
  fetchProfileOverview: api.overview
}))
vi.mock('skinview3d', () => ({
  SkinViewer: class {
    constructor() {
      throw new Error('no WebGL in tests')
    }
  },
  WalkingAnimation: class {}
}))

const { NotFoundError } = await import('../../../src/renderer/src/js/arfforniaApi')
const { default: Profile } = await import('../../../src/renderer/src/pages/Profile.vue')
const { default: i18n } = await import('../../../src/renderer/src/i18n/translator')

async function render(path = '/profile/PlayerOne') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/profile/:username?', component: Profile },
      { path: '/stages', component: { template: '<div />' } }
    ]
  })
  router.push(path)
  await router.isReady()
  const wrapper = mount(Profile, { global: { plugins: [router, i18n] } })
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  setActivePinia(createPinia())
  i18n.global.locale.value = 'en'
  api.overview.mockReset()
  globalThis.window.api = { logger: vi.fn(), openWebsite: vi.fn() }
})

describe('Profile page', () => {
  it('draws every block of the website profile', async () => {
    api.overview.mockResolvedValue(profileOverview)

    const page = await render()

    expect(page.find('[data-profile-name]').text()).toBe('PlayerOne')
    expect(page.findAll('.profile-tiles .ui-tile')).toHaveLength(4)
    expect(page.findAll('[data-streak-week] .profile-day')).toHaveLength(7)
    expect(page.findAll('.profile-heat__week')).toHaveLength(26)
    expect(page.findAll('[data-profile-next] .profile-mil')).toHaveLength(3)
    expect(page.findAll('[data-profile-recent] li')).toHaveLength(3)
    expect(page.findAll('[data-badge-list] .badge-card')).toHaveLength(5)
  })

  it('leaves out the balance and the waiting keys when the website keeps them private', async () => {
    api.overview.mockResolvedValue({
      ...profileOverview,
      money: undefined,
      keys_waiting: undefined
    })

    const page = await render()

    expect(page.findAll('.profile-tiles .ui-tile')).toHaveLength(3)
    expect(page.find('.profile-facts').text()).not.toContain('Money')
  })

  it('shows the private messages of the website when progress and badges are hidden', async () => {
    api.overview.mockResolvedValue({
      ...profileOverview,
      progress_visible: false,
      heatmap: null,
      module: null,
      next: [],
      recent: [],
      badges: { private: true }
    })

    const page = await render()

    expect(page.find('[data-profile-next] .profile-empty').text()).toBe(
      'This progression is private.'
    )
    expect(page.find('[data-badge-wall] .profile-empty').text()).toBe(
      'This player keeps their badges private.'
    )
  })

  it('offers a retry when the website does not answer', async () => {
    api.overview.mockRejectedValueOnce(new Error('offline')).mockResolvedValue(profileOverview)

    const page = await render()
    await page.find('[data-profile-error="error"] button').trigger('click')
    await flushPromises()

    expect(page.find('[data-profile-state="ready"]').exists()).toBe(true)
  })

  it('says when the player is unknown', async () => {
    api.overview.mockRejectedValue(new NotFoundError('nope'))

    const page = await render('/profile/Nobody')

    expect(page.find('[data-profile-error="not_found"]').exists()).toBe(true)
  })

  it('asks a signed-out visitor to log in', async () => {
    const page = await render('/profile')

    expect(page.find('[data-profile-state="signed_out"]').text()).toContain('Log in')
    expect(api.overview).not.toHaveBeenCalled()
  })

  it('shows the last known profile at once on the next visit, then refreshes it', async () => {
    api.overview.mockResolvedValueOnce(profileOverview)
    await render()
    let answer
    api.overview.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)))

    const page = await render()
    expect(page.attributes('data-profile-state')).toBe('ready')
    answer({ ...profileOverview, progress_points: 999 })
    await flushPromises()

    expect(page.find('[data-profile-facts]').text()).toContain('999')
  })

  it('drops the last known profile when the player no longer exists', async () => {
    api.overview.mockResolvedValueOnce(profileOverview)
    await render()
    api.overview.mockRejectedValueOnce(new NotFoundError('gone'))

    const page = await render()

    expect(page.find('[data-profile-error="not_found"]').exists()).toBe(true)
    expect(page.find('[data-profile-facts]').exists()).toBe(false)
  })

  it('never fades an element that holds a glass panel', async () => {
    api.overview.mockResolvedValue(profileOverview)

    const page = await render()

    // A parent with a moving opacity switches the backdrop blur of its panels off.
    expect(page.findAll('[data-open] .ui-panel')).toHaveLength(0)
  })
})
