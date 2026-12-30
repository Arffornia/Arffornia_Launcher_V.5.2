import { EventEmitter } from 'events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { quitAfterSaves } from '../../src/main/quitAfterSaves'

let app
beforeEach(() => {
  vi.useFakeTimers()
  app = Object.assign(new EventEmitter(), { quit: vi.fn() })
})
afterEach(() => vi.useRealTimers())

function willQuit() {
  const event = { preventDefault: vi.fn() }
  app.emit('will-quit', event)
  return event
}

describe('quitAfterSaves', () => {
  it('lets the launcher close at once when nothing is being saved', () => {
    quitAfterSaves(app, { isSaving: () => false, settled: vi.fn() })

    expect(willQuit().preventDefault).not.toHaveBeenCalled()
  })

  it('closes once the session is saved', async () => {
    let saved
    const settled = new Promise((resolve) => (saved = resolve))
    quitAfterSaves(app, { isSaving: () => true, settled: () => settled })

    expect(willQuit().preventDefault).toHaveBeenCalled()
    expect(app.quit).not.toHaveBeenCalled()
    saved()
    await vi.advanceTimersByTimeAsync(0)

    expect(app.quit).toHaveBeenCalledTimes(1)
  })

  it('closes anyway when the keyring never answers', async () => {
    quitAfterSaves(app, { isSaving: () => true, settled: () => new Promise(() => {}) })

    willQuit()
    await vi.advanceTimersByTimeAsync(3000)

    expect(app.quit).toHaveBeenCalledTimes(1)
    expect(willQuit().preventDefault).not.toHaveBeenCalled()
  })
})
