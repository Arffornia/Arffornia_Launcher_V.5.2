// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import en from '../../../src/renderer/src/i18n/locales/en.json'
import fr from '../../../src/renderer/src/i18n/locales/fr.json'
import Notification from '../../../src/renderer/src/components/Notification.vue'
import GlobalProgressBar from '../../../src/renderer/src/components/GlobalProgressBar.vue'

const i18n = (locale) => createI18n({ legacy: false, locale, messages: { en, fr } })

let progressHandler
beforeEach(() => {
  window.api = {
    launchMC: vi.fn(async () => {}),
    logger: vi.fn(),
    onGlobalProgress: (cb) => {
      progressHandler = cb
      return () => {}
    }
  }
})
afterEach(() => delete window.api)

const mountNotification = (props, locale = 'fr') =>
  mount(Notification, {
    props: { id: 1, type: 'error', ...props },
    global: { plugins: [i18n(locale)] }
  })

describe('network failure notification', () => {
  it('says in French which service is unreachable and what to do', () => {
    // Act
    const wrapper = mountNotification({
      messageKey: 'notifications.network_unreachable',
      params: { host: 'test.arffornia.com' },
      action: 'retry_launch'
    })

    // Assert
    expect(wrapper.find('.title').text()).toBe(
      "Le site d'Arffornia est injoignable. Vérifie ta connexion, puis réessaie."
    )
  })

  it('says it in English too', () => {
    // Act
    const wrapper = mountNotification(
      {
        messageKey: 'notifications.network_unreachable',
        params: { host: 'test.arffornia.com' }
      },
      'en'
    )

    // Assert
    expect(wrapper.find('.title').text()).toBe(
      'The Arffornia website is unreachable. Check your connection, then try again.'
    )
  })

  it('never shows a raw host, even an unknown one', () => {
    // Act
    const wrapper = mountNotification(
      { messageKey: 'notifications.network_timeout', params: { host: 'cdn.example.org' } },
      'en'
    )

    // Assert
    expect(wrapper.find('.title').text()).not.toContain('example.org')
  })

  it('relaunches the game and closes itself when Retry is clicked', async () => {
    // Arrange
    const wrapper = mountNotification({
      messageKey: 'notifications.network_unreachable',
      params: { host: 'test.arffornia.com' },
      action: 'retry_launch'
    })

    // Act
    await wrapper.find('.action-btn').trigger('click')

    // Assert
    expect(window.api.launchMC).toHaveBeenCalledTimes(1)
    expect(wrapper.emitted('close')).toEqual([[1]])
  })

  it('installs again, without starting the game, when the Retry of an install is clicked', async () => {
    window.api.installGame = vi.fn()
    const wrapper = mountNotification({
      messageKey: 'notifications.install_failed',
      action: 'retry_install'
    })

    await wrapper.find('.action-btn').trigger('click')

    expect(window.api.installGame).toHaveBeenCalledTimes(1)
    expect(window.api.launchMC).not.toHaveBeenCalled()
  })

  it('has no Retry button without the retry action', () => {
    const wrapper = mountNotification({ messageKey: 'notifications.shader_installed' })

    expect(wrapper.find('.action-btn').exists()).toBe(false)
  })
})

describe('progress bar while retrying', () => {
  it('shows the retry with the service name and the try number, even before any progress', async () => {
    // Arrange
    const wrapper = mount(GlobalProgressBar, { global: { plugins: [i18n('en')] } })

    // Act
    progressHandler({
      value: 0,
      stepName: 'IDLE',
      retry: { attempt: 2, max: 4, host: 'test.arffornia.com' }
    })
    await wrapper.vm.$nextTick()

    // Assert
    expect(wrapper.text()).toContain('The Arffornia website: network hiccup, retrying (2/4)...')
  })
})

describe('install progress', () => {
  it.each([
    ['fr', 'mods', 'Mod 12 sur 38'],
    ['en', 'mods', 'Mod 12 of 38'],
    ['fr', 'files', 'Réglages du pack, 12 sur 38'],
    ['en', 'files', 'Pack settings, 12 of 38']
  ])('shows a plain count in %s for %s', async (locale, kind, text) => {
    // Arrange
    const wrapper = mount(GlobalProgressBar, { global: { plugins: [i18n(locale)] } })

    // Act
    progressHandler({
      value: 0.41,
      stepName: 'UPDATING_MODS',
      count: { kind, index: 12, total: 38 }
    })
    await wrapper.vm.$nextTick()

    // Assert
    expect(wrapper.find('.lg-step').text()).toBe(text)
  })

  it('names the mod when its name is known', async () => {
    const wrapper = mount(GlobalProgressBar, { global: { plugins: [i18n('fr')] } })

    progressHandler({
      value: 0.41,
      stepName: 'UPDATING_MODS',
      count: { kind: 'mods', index: 12, total: 38, name: 'Applied Energistics 2' }
    })
    await wrapper.vm.$nextTick()

    expect(wrapper.find('.lg-step').text()).toBe('Mod 12 sur 38 : Applied Energistics 2')
  })
})
