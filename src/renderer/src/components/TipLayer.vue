<template>
  <div
    :id="TIP_ID"
    ref="el"
    class="lf-tip"
    role="tooltip"
    :class="[`is-${side}`, { 'is-on': shown }]"
    :style="{ transform: `translate(${x}px, ${y}px)` }"
    :hidden="!text"
  >
    {{ text }}
  </div>
</template>

<script setup>
// One tooltip for the whole launcher: any element with data-tip="text" gets it on hover (after a
// short delay) and on keyboard focus. data-tip-side="right|left|top|bottom" picks the side; by
// default it opens below in the top bar and above elsewhere.
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

const TIP_ID = 'lf-tip'
const HOVER_DELAY_MS = 100
const GAP = 8
const MARGIN = 6

const el = ref(null)
const text = ref('')
const side = ref('bottom')
const shown = ref(false)
const x = ref(0)
const y = ref(0)
let anchor = null
let timer = null

function sideFor(target) {
  const wanted = target.dataset.tipSide
  if (wanted) return wanted
  return target.getBoundingClientRect().top < 80 ? 'bottom' : 'top'
}

async function show(target) {
  anchor = target
  text.value = target.dataset.tip
  side.value = sideFor(target)
  shown.value = false
  target.setAttribute('aria-describedby', TIP_ID)
  await nextTick()
  if (anchor !== target || !el.value) return
  const a = target.getBoundingClientRect()
  const w = el.value.offsetWidth
  const h = el.value.offsetHeight
  let left
  let top
  if (side.value === 'right' || side.value === 'left') {
    left = side.value === 'right' ? a.right + GAP : a.left - GAP - w
    top = a.top + (a.height - h) / 2
  } else {
    left = a.left + (a.width - w) / 2
    top = side.value === 'bottom' ? a.bottom + GAP : a.top - GAP - h
  }
  x.value = Math.round(Math.min(Math.max(left, MARGIN), innerWidth - w - MARGIN))
  y.value = Math.round(Math.min(Math.max(top, MARGIN), innerHeight - h - MARGIN))
  shown.value = true
}

function hide() {
  clearTimeout(timer)
  anchor?.removeAttribute('aria-describedby')
  anchor = null
  shown.value = false
  text.value = ''
}

const tipOf = (node) => (node instanceof Element ? node.closest('[data-tip]') : null)

function onOver(event) {
  const target = tipOf(event.target)
  if (target === anchor) return
  clearTimeout(timer)
  if (!target) return hide()
  if (anchor) hide()
  timer = setTimeout(() => target.isConnected && show(target), HOVER_DELAY_MS)
}

function onOut(event) {
  const from = tipOf(event.target)
  if (from && !from.contains(event.relatedTarget)) {
    clearTimeout(timer)
    if (from === anchor) hide()
  }
}

function onFocus(event) {
  const target = tipOf(event.target)
  if (target && target.matches(':focus-visible')) {
    clearTimeout(timer)
    show(target)
  }
}

function onBlur(event) {
  if (tipOf(event.target) === anchor) hide()
}

function onKey(event) {
  if (event.key === 'Escape' && anchor) hide()
}

const listeners = {
  pointerover: onOver,
  pointerout: onOut,
  focusin: onFocus,
  focusout: onBlur,
  pointerdown: hide,
  keydown: onKey,
  wheel: hide
}

onMounted(() => {
  for (const [name, fn] of Object.entries(listeners)) document.addEventListener(name, fn, true)
})
onBeforeUnmount(() => {
  hide()
  for (const [name, fn] of Object.entries(listeners)) document.removeEventListener(name, fn, true)
})
</script>
