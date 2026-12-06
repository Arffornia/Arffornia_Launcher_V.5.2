import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createUiSound, DEFAULT_VOLUME, UI_SOUNDS } from '../../../src/renderer/src/js/uiSound'

const urls = Object.fromEntries(UI_SOUNDS.map((name) => [name, `/sounds/${name}.ogg`]))

function fakeContext() {
  const context = {
    state: 'running',
    destination: {},
    started: [],
    resume: vi.fn(async () => {}),
    createGain: () => ({ gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() }),
    decodeAudioData: vi.fn(async (bytes) => ({ bytes })),
    createBufferSource() {
      const source = {
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(() => context.started.push(source)),
        onended: null
      }
      return source
    }
  }
  return context
}

let clock
let context
let sound

beforeEach(async () => {
  clock = 0
  context = fakeContext()
  sound = createUiSound({
    urls,
    createContext: () => context,
    fetchBytes: async (url) => url,
    now: () => clock
  })
  await sound.load()
})

const finishAll = () => context.started.splice(0).forEach((source) => source.onended())

describe('ui sound service', () => {
  it('decodes every sound once, before the first play', () => {
    expect(context.decodeAudioData).toHaveBeenCalledTimes(UI_SOUNDS.length)
  })

  it('plays a loaded sound', () => {
    expect(sound.play('click')).toBe(true)
  })

  it('stays silent when the player turned the sounds off', () => {
    sound.setEnabled(false)

    expect(sound.play('click')).toBe(false)
  })

  it('stays silent while the game runs', () => {
    sound.setSuppressed(true)

    expect(sound.play('toast')).toBe(false)
  })

  it('stays silent at volume zero', () => {
    sound.setVolume(0)

    expect(sound.play('click')).toBe(false)
  })

  it('plays a burst of the same sound only once', () => {
    sound.play('click')
    clock += 10

    expect(sound.play('click')).toBe(false)
  })

  it('plays the same sound again after its cooldown', () => {
    sound.play('click')
    clock += 100

    expect(sound.play('click')).toBe(true)
  })

  it('skips the hover tick right after a click', () => {
    sound.play('click')
    clock += 20

    expect(sound.play('hover')).toBe(false)
  })

  it('never stacks more than four sounds at once', () => {
    const names = ['click', 'play', 'page', 'toast', 'error']
    const played = names.map((name) => sound.play(name))

    expect(played).toEqual([true, true, true, true, false])
  })

  it('frees a voice when a sound ends', () => {
    ;['click', 'play', 'page', 'toast'].forEach((name) => sound.play(name))
    finishAll()

    expect(sound.play('error')).toBe(true)
  })

  it('resumes an audio context the browser suspended', () => {
    context.state = 'suspended'

    sound.play('click')

    expect(context.resume).toHaveBeenCalledOnce()
  })

  it('ignores an unknown sound', () => {
    expect(sound.play('nope')).toBe(false)
  })

  it('keeps the other sounds when one file fails to load', async () => {
    const onError = vi.fn()
    const broken = createUiSound({
      urls,
      createContext: fakeContext,
      fetchBytes: async (url) => {
        if (url.includes('error')) throw new Error('404')
        return url
      },
      onError
    })

    await broken.load()

    expect(broken.loaded).toBe(UI_SOUNDS.length - 1)
    expect(onError).toHaveBeenCalledOnce()
  })

  it('starts at a low volume', () => {
    expect(DEFAULT_VOLUME).toBeLessThanOrEqual(50)
  })
})
