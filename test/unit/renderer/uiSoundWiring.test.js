// @vitest-environment happy-dom
import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { installUiSounds } from '../../../src/renderer/src/js/uiSoundWiring'
import { useNotificationStore } from '../../../src/renderer/src/stores/notificationStore'

let sound
let router
let uninstall

beforeEach(async () => {
  setActivePinia(createPinia())
  sound = { play: vi.fn(() => true) }
  const page = { template: '<div />' }
  router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: page },
      { path: '/settings', component: page }
    ]
  })
  await router.push('/')
  document.body.innerHTML = `
    <nav><a class="lf-nav__it" href="#/settings"><span class="lf-tile"><img></span></a></nav>
    <button class="plain">Save</button>
    <button class="off" disabled>Off</button>
    <button class="lb-play"><span class="face">Play</span></button>
    <p class="text">Hello</p>`
  uninstall = installUiSounds(sound, { router, notifications: useNotificationStore() })
})

afterEach(() => uninstall())

const click = (selector) => document.querySelector(selector).click()

describe('interface sound hooks', () => {
  it('click a button', () => {
    click('.plain')

    expect(sound.play).toHaveBeenCalledWith('click')
  })

  it('play the lever sound on the play button, from any part of it', () => {
    click('.lb-play .face')

    expect(sound.play.mock.calls).toEqual([['play']])
  })

  it('stay silent on a disabled button', () => {
    document.querySelector('.off').dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(sound.play).not.toHaveBeenCalled()
  })

  it('stay silent on plain text', () => {
    click('.text')

    expect(sound.play).not.toHaveBeenCalled()
  })

  it('leave nav links to the page change sound', () => {
    document.querySelector('.lf-nav__it').addEventListener('click', (e) => e.preventDefault())

    click('.lf-nav__it')

    expect(sound.play).not.toHaveBeenCalledWith('click')
  })

  it('tick once when the pointer enters a nav tile, not when it moves inside', () => {
    const tile = document.querySelector('.lf-nav__it')
    const img = tile.querySelector('img')
    tile.dispatchEvent(
      new PointerEvent('pointerover', { bubbles: true, relatedTarget: document.body })
    )
    img.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, relatedTarget: tile }))

    expect(sound.play.mock.calls).toEqual([['hover']])
  })

  it('whoosh on a page change', async () => {
    await router.push('/settings')

    expect(sound.play).toHaveBeenCalledWith('page')
  })

  it('chime on a toast and knock on an error', () => {
    const notifications = useNotificationStore()

    notifications.addNotification('notifications.a', 'msg')
    notifications.addNotification('notifications.b', 'error')

    expect(sound.play.mock.calls).toEqual([['toast'], ['error']])
  })
})
