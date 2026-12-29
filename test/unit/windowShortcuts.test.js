import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({ Menu: {}, app: {} }))
vi.mock('../../src/main/interfaceSize', () => ({ interfaceSizeShortcuts: {} }))
const { windowShortcut } = await import('../../src/main/windowShortcuts')

const press = (key, code, extra = {}) => ({ type: 'keyDown', key, code, control: true, ...extra })

describe('window shortcuts', () => {
  it.each([
    ['Ctrl +', press('+', 'Equal', { shift: true }), 'larger'],
    ['Ctrl = (same key, unshifted)', press('=', 'Equal'), 'larger'],
    ['Ctrl + on the number pad', press('+', 'NumpadAdd'), 'larger'],
    ['Ctrl - on AZERTY', press('-', 'Digit6'), 'smaller'],
    ['Ctrl 0 on AZERTY', press('à', 'Digit0'), 'reset'],
    ['Ctrl R', press('r', 'KeyR'), 'block'],
    ['Ctrl P', press('p', 'KeyP'), 'block'],
    ['F5', press('F5', 'F5', { control: false }), 'block'],
    ['F11', press('F11', 'F11', { control: false }), 'fullscreen'],
    ['Ctrl K, for the page', press('k', 'KeyK'), null],
    ['Ctrl C, for the page', press('c', 'KeyC'), null],
    ['a letter', press('r', 'KeyR', { control: false }), null],
    ['AltGr 0, which types @ on AZERTY', press('@', 'Digit0', { alt: true }), null]
  ])('reads %s', (_name, input, action) => {
    expect(windowShortcut(input, 'linux')).toBe(action)
  })
})
