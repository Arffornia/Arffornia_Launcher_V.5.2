// A page lets you select every label, drag every picture and print; an application does not.
// The text rules are in assets/app-feel.css. Text fields, and text marked data-copy, keep the usual
// behaviour.

const EDITABLE = 'input, textarea, [contenteditable="true"]'
const COPYABLE = `${EDITABLE}, [data-copy]`

const isIn = (event, selector) => !!event.target?.closest?.(selector)

function onKeydown(event) {
  document.documentElement.dataset.input = 'keyboard'
  const isSelectAll = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a'
  if (isSelectAll && !isIn(event, EDITABLE)) event.preventDefault()
}

function onPointerdown() {
  document.documentElement.dataset.input = 'pointer'
}

function onMiddleButton(event) {
  if (event.button === 1 && !isIn(event, EDITABLE)) event.preventDefault()
}

const preventOutside = (selector) => (event) => {
  if (!isIn(event, selector)) event.preventDefault()
}

const LISTENERS = {
  keydown: onKeydown,
  pointerdown: onPointerdown,
  mousedown: onMiddleButton,
  auxclick: onMiddleButton,
  dragstart: preventOutside(COPYABLE),
  dragover: preventOutside(EDITABLE),
  drop: preventOutside(EDITABLE),
  contextmenu: preventOutside(COPYABLE)
}

/** @returns {() => void} removes the listeners */
export function installAppFeel() {
  for (const [name, listener] of Object.entries(LISTENERS)) {
    document.addEventListener(name, listener, true)
  }
  return () => {
    for (const [name, listener] of Object.entries(LISTENERS)) {
      document.removeEventListener(name, listener, true)
    }
  }
}
