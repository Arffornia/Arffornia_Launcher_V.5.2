// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { default: Home } = await import('../../../src/renderer/src/pages/Home.vue')
const { INSTALL_CHECK_MS } = await import('../../../src/renderer/src/js/useInstallState')
const { default: i18n } = await import('../../../src/renderer/src/i18n/translator')
const { useServerStore } = await import('../../../src/renderer/src/stores/serverStore')
const { useShellStore } = await import('../../../src/renderer/src/stores/shellStore')
const { useUserStore } = await import('../../../src/renderer/src/stores/userStore')

enableAutoUnmount(afterEach)
afterEach(() => vi.useRealTimers())

let api
beforeEach(() => {
  setActivePinia(createPinia())
  i18n.global.locale.value = 'fr'
  api = {
    logger: vi.fn(),
    getServerSplash: vi.fn(async () => null),
    getInstallState: vi.fn(async () => 'missing'),
    launchMC: vi.fn(async () => {}),
    installGame: vi.fn(async () => {})
  }
  globalThis.window.api = api
  useUserStore().isAuth = true
})

async function openHome(serverState = 'closed') {
  useServerStore().state = serverState
  const wrapper = mount(Home, {
    global: {
      plugins: [i18n],
      directives: { rv: {} },
      stubs: { HomeNews: true, HomeShop: true, HomeHalls: true }
    }
  })
  await flushPromises()
  const button = wrapper.find('.lb-play')
  return {
    button,
    label: () => button.text(),
    isGrey: () => button.attributes('disabled') !== undefined,
    note: () => (wrapper.find('.lh-note').exists() ? wrapper.find('.lh-note').text() : null)
  }
}

describe('the main button while the server is closed', () => {
  it('installs, and never launches, while something is missing', async () => {
    const home = await openHome()

    expect(home.label()).toBe('Installer')
    await home.button.trigger('click')
    await flushPromises()

    expect(api.installGame).toHaveBeenCalledTimes(1)
    expect(api.launchMC).not.toHaveBeenCalled()
  })

  it('is grey once everything is there, and says that it opens by itself', async () => {
    api.getInstallState.mockResolvedValue('ready')

    const home = await openHome()

    expect(home.label()).toBe('Serveur fermé')
    expect(home.isGrey()).toBe(true)
    expect(home.note()).toBe(
      "Prêt. Le serveur est fermé pour l'instant. Le bouton Jouer s'activera tout seul à l'ouverture."
    )
  })

  it('offers an update that came out while the player waits', async () => {
    vi.useFakeTimers()
    api.getInstallState.mockResolvedValue('ready')
    const home = await openHome()

    api.getInstallState.mockResolvedValue('update')
    await vi.advanceTimersByTimeAsync(INSTALL_CHECK_MS)

    expect(home.label()).toBe('Installer')
    expect(home.note()).toContain('mise à jour')
  })

  it('checks again after an install', async () => {
    const home = await openHome()
    const shell = useShellStore()

    shell.setGameRunning(true, true, true)
    await flushPromises()
    expect(home.label()).toBe('Installation')
    expect(home.note()).toBeNull()
    api.getInstallState.mockResolvedValue('ready')
    shell.setGameRunning(false)
    await flushPromises()

    expect(home.label()).toBe('Serveur fermé')
  })

  it('becomes Play by itself when the server opens', async () => {
    api.getInstallState.mockResolvedValue('ready')
    const home = await openHome()

    useServerStore().state = 'open'
    await flushPromises()

    expect(home.label()).toBe('Jouer')
    expect(home.isGrey()).toBe(false)
    expect(home.note()).toBeNull()
  })

  it('only installs when the server opens during the sign-in of an install', async () => {
    const user = useUserStore()
    user.isAuth = false
    user.login = vi.fn(async () => {
      useServerStore().state = 'open'
      user.isAuth = true
    })
    const home = await openHome()

    await home.button.trigger('click')
    await flushPromises()

    expect(api.installGame).toHaveBeenCalledTimes(1)
    expect(api.launchMC).not.toHaveBeenCalled()
  })

  it('stays grey when the install cannot be checked', async () => {
    api.getInstallState.mockRejectedValue(new Error('no'))

    const home = await openHome()

    expect(home.isGrey()).toBe(true)
    expect(home.note()).toBe(
      "Le serveur est fermé pour l'instant. Le bouton Jouer s'activera tout seul à l'ouverture."
    )
  })

  it('does not look at the install while the server is open', async () => {
    const home = await openHome('open')

    expect(home.label()).toBe('Jouer')
    expect(api.getInstallState).not.toHaveBeenCalled()
  })
})
