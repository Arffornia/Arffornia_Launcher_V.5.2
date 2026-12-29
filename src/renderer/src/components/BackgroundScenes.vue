<template>
  <div class="lf-bg" aria-hidden="true">
    <div class="lf-scenes">
      <div
        v-for="layer in layers"
        :key="layer.key"
        :ref="(el) => (layer.box = el)"
        class="lf-scene-layer"
        :class="{ 'is-on': layer.on }"
        :style="{ zIndex: layer.z }"
        :data-layer="layer.scene.id"
      >
        <img :src="layer.image" alt="" draggable="false" :style="{ objectPosition: layer.pos }" />
        <video
          v-if="layer.video && canMove"
          :ref="(el) => (layer.el = el)"
          :src="layer.video"
          :style="{ objectPosition: layer.pos }"
          :class="{ 'is-playing': layer.moving }"
          preload="auto"
          muted
          loop
          playsinline
          @timeupdate="onFrame(layer)"
        ></video>
      </div>
    </div>
    <div class="lf-shade"></div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, shallowReactive, ref, watch } from 'vue'
import { useShellStore } from '../stores/shellStore'
import { SCENES, sceneMedia } from '../js/scenes'
import { reducedMotion } from '../js/reveal'

// Same length as the opacity transition of .lf-scene-layer (assets/launcher.css).
const FADE_MS = 1400
// A video that cannot start must not hold the scene change: its still picture fades in instead.
const START_LIMIT_MS = 1500

const shell = useShellStore()
const canMove = computed(() => !reducedMotion() && shell.animations)
const layers = ref([])
let current = null
let nextKey = 0
let topZ = 0
let turn = 0
const timers = new Set()

function later(fn, ms) {
  const id = setTimeout(() => {
    timers.delete(id)
    fn()
  }, ms)
  timers.add(id)
}

function layerOf(index) {
  const scene = SCENES[index]
  const { image, video } = sceneMedia(scene, shell.theme)
  const known = layers.value.find((l) => l.image === image && !l.on)
  if (known) return known
  const layer = shallowReactive({
    key: nextKey++,
    scene,
    image,
    video,
    pos: scene.pos || null,
    z: 0,
    on: false,
    moving: false,
    box: null,
    el: null,
    onMoving: null
  })
  layers.value = [...layers.value, layer]
  return layer
}

function onFrame(layer) {
  if (layer.moving || !layer.el?.currentTime) return
  layer.moving = true
  layer.onMoving?.()
}

const play = (layer) => layer.el?.play().catch(() => {})

async function untilMoving(layer) {
  if (!layer.video || !canMove.value || shell.motionPaused) return
  await nextTick()
  const moving = new Promise((resolve) => {
    layer.onMoving = resolve
    later(resolve, START_LIMIT_MS)
  })
  play(layer)
  if (!layer.moving) await moving
}

/** The picture of the new theme takes over at once: a night scene must not stay behind a light page. */
async function cutTo(index) {
  const mine = ++turn
  const layer = layerOf(index)
  layer.z = ++topZ
  layer.on = true
  current = layer
  await nextTick()
  if (!shell.motionPaused) play(layer)
  // The old picture stays under the new one until it can be drawn. A broken picture must not keep it there.
  await layer.box
    ?.querySelector('img')
    .decode()
    .catch(() => {})
  if (mine !== turn) return
  layers.value = [layer]
  later(() => mine === turn && prepareNext(), FADE_MS)
}

async function show(index) {
  const mine = ++turn
  const layer = layerOf(index)
  await untilMoving(layer)
  await nextTick()
  if (mine !== turn) return
  // A layer that was just added has no style yet: without this read it would appear without a fade.
  if (layer.box) void getComputedStyle(layer.box).opacity
  layer.z = ++topZ
  layer.on = true
  current = layer
  // The layers below stay opaque until the new one covers them, so the page never shows through.
  later(() => {
    if (mine !== turn) return
    layers.value = [layer]
    prepareNext()
  }, FADE_MS)
}

/** Loads the next scene behind the current one, so that its video starts at once. */
function prepareNext() {
  if (shell.motionPaused) return
  layerOf((shell.sceneIndex + 1) % SCENES.length)
}

watch(
  () => [shell.sceneIndex, shell.theme],
  ([index, theme], [, oldTheme]) => (theme === oldTheme ? show(index) : cutTo(index))
)
watch(
  () => shell.motionPaused,
  async (paused) => {
    await nextTick()
    if (paused) layers.value.forEach((l) => l.el?.pause())
    else if (current) play(current)
  }
)

onMounted(() => {
  const first = layerOf(shell.sceneIndex)
  first.on = true
  current = first
  if (!shell.motionPaused) play(first)
  later(() => turn === 0 && prepareNext(), FADE_MS)
})
onBeforeUnmount(() => {
  turn++
  timers.forEach(clearTimeout)
})
</script>
