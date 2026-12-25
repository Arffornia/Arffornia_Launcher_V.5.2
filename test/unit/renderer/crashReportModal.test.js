// @vitest-environment happy-dom
import { flushPromises, mount } from '@vue/test-utils'
import { createI18n } from 'vue-i18n'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import en from '../../../src/renderer/src/i18n/locales/en.json'
import fr from '../../../src/renderer/src/i18n/locales/fr.json'
import CrashReportModal from '../../../src/renderer/src/components/CrashReportModal.vue'

let crashHandler
beforeEach(() => {
  window.api = {
    onCrashDetected: (cb) => {
      crashHandler = cb
      return () => {}
    },
    sendCrashReport: vi.fn(async () => true),
    dismissCrashReport: vi.fn(async () => {})
  }
})
afterEach(() => {
  delete window.api
  document.body.innerHTML = ''
})

const mountModal = (locale = 'fr') =>
  mount(CrashReportModal, {
    global: { plugins: [createI18n({ legacy: false, locale, messages: { en, fr } })] },
    attachTo: document.body
  })

async function crashed(info = { exitCode: -1, hasCrashReport: true }) {
  crashHandler(info)
  await flushPromises()
}

const dialog = () => document.querySelector('[role="dialog"]')

describe('crash report modal', () => {
  it('stays hidden until the game crashes', () => {
    mountModal()

    expect(dialog()).toBeNull()
  })

  it.each([
    ['fr', "Relance le jeu. Si cela recommence, répare l'installation dans les Réglages."],
    ['en', 'Start the game again. If it happens again, repair the installation in Settings.']
  ])('says in %s what to do next', async (locale, advice) => {
    mountModal(locale)

    await crashed()

    expect(dialog().querySelector('.crash-advice').textContent).toBe(advice)
  })

  it('asks in French, with tutoiement, whether to send the report', async () => {
    // Arrange
    mountModal('fr')

    // Act
    await crashed()

    // Assert
    expect(dialog().querySelector('.crash-question').textContent).toBe(
      'Le jeu a planté. Envoyer le rapport à l’équipe ?'
    )
    expect([...dialog().querySelectorAll('button')].map((b) => b.textContent.trim())).toEqual([
      'Ignorer',
      'Envoyer'
    ])
  })

  it('asks in English too', async () => {
    mountModal('en')

    await crashed()

    expect(dialog().querySelector('.crash-question').textContent).toBe(
      'The game crashed. Send the report to the team?'
    )
  })

  it('sends the comment and closes', async () => {
    // Arrange
    mountModal()
    await crashed()
    const textarea = dialog().querySelector('textarea')
    textarea.value = 'Crash au spawn'
    textarea.dispatchEvent(new Event('input'))

    // Act
    dialog().querySelector('.ui-btn--primary').click()
    await flushPromises()

    // Assert
    expect(window.api.sendCrashReport).toHaveBeenCalledWith('Crash au spawn')
    expect(dialog()).toBeNull()
  })

  it('closes without sending when the player ignores it', async () => {
    // Arrange
    mountModal()
    await crashed()

    // Act
    dialog().querySelector('.ui-btn--ghost').click()
    await flushPromises()

    // Assert
    expect([window.api.sendCrashReport.mock.calls.length, dialog()]).toEqual([0, null])
    expect(window.api.dismissCrashReport).toHaveBeenCalled()
  })
})
