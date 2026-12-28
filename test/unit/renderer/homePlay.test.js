// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { default: Home } = await import('../../../src/renderer/src/pages/Home.vue')
const { default: i18n } = await import('../../../src/renderer/src/i18n/translator')
const { useUserStore } = await import('../../../src/renderer/src/stores/userStore')

let endSignIn, api
beforeEach(() => {
  setActivePinia(createPinia())
  i18n.global.locale.value = 'fr'
  const signIn = new Promise((resolve) => (endSignIn = resolve))
  api = {
    logger: vi.fn(),
    getServerSplash: vi.fn(async () => null),
    getUserName: vi.fn(async () => 'Camille'),
    loginMS: vi.fn(() => signIn),
    launchMC: vi.fn(async () => {})
  }
  globalThis.window.api = api
})

function playButton() {
  const wrapper = mount(Home, {
    global: {
      plugins: [i18n],
      directives: { rv: {} },
      stubs: { HomeNews: true, HomeShop: true, HomeHalls: true }
    }
  })
  return wrapper.find('.lb-play')
}

describe('the Play button of a signed-out player', () => {
  it('says that it is signing in, and stays usable to bring the Microsoft window back', async () => {
    const button = playButton()

    await button.trigger('click')

    expect(button.text()).toBe('Connexion')
    expect(button.attributes('disabled')).toBeUndefined()
  })

  it('starts the game once, however many times it was clicked', async () => {
    const button = playButton()

    await button.trigger('click')
    await button.trigger('click')
    await button.trigger('click')
    endSignIn(true)
    await flushPromises()

    expect(api.loginMS).toHaveBeenCalledTimes(3)
    expect(api.launchMC).toHaveBeenCalledTimes(1)
  })

  it('starts the game when the sign-in had begun from the profile button', async () => {
    const button = playButton()
    useUserStore().login()

    await button.trigger('click')
    endSignIn(true)
    await flushPromises()

    expect(api.launchMC).toHaveBeenCalledTimes(1)
  })

  it('can be used again after a sign-in that failed', async () => {
    const button = playButton()

    await button.trigger('click')
    endSignIn(false)
    await flushPromises()

    expect(button.text()).toBe('Jouer')
    expect(api.launchMC).not.toHaveBeenCalled()
  })
})
