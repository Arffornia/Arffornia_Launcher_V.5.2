// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installAppFeel } from '../../../src/renderer/src/js/appFeel'

let uninstall
beforeEach(() => {
  document.body.innerHTML = '<p>label</p><img alt="" /><input /><b data-copy>1.2.3</b>'
  uninstall = installAppFeel()
})
afterEach(() => uninstall())

function isPrevented(selector, type, init = {}) {
  const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), init)
  document.querySelector(selector).dispatchEvent(event)
  return event.defaultPrevented
}

describe('application feel', () => {
  it.each([
    ['Ctrl A on a label', 'p', 'keydown', { ctrlKey: true, key: 'a' }],
    ['dragging a picture', 'img', 'dragstart', {}],
    ['a middle click on a label', 'p', 'mousedown', { button: 1 }],
    ['the context menu of a label', 'p', 'contextmenu', {}],
    ['dropping a file on the page', 'p', 'drop', {}]
  ])('stops %s', (_name, selector, type, init) => {
    expect(isPrevented(selector, type, init)).toBe(true)
  })

  it.each([
    ['Ctrl A in a text field', 'input', 'keydown', { ctrlKey: true, key: 'a' }],
    ['the context menu of a text to copy', '[data-copy]', 'contextmenu', {}],
    ['a plain key', 'p', 'keydown', { key: 'a' }],
    ['a left click', 'p', 'mousedown', { button: 0 }]
  ])('keeps %s', (_name, selector, type, init) => {
    expect(isPrevented(selector, type, init)).toBe(false)
  })

  it('knows whether the last input was the mouse or the keyboard', () => {
    isPrevented('p', 'pointerdown')
    expect(document.documentElement.dataset.input).toBe('pointer')

    isPrevented('p', 'keydown', { key: 'Tab' })

    expect(document.documentElement.dataset.input).toBe('keyboard')
  })
})
