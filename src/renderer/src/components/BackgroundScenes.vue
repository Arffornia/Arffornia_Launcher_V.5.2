<template>
  <div ref="root" class="lf-bg" aria-hidden="true">
    <div class="lf-scenes">
      <div
        v-for="layer in layers"
        :key="layer.key"
        class="lf-scene-layer"
        :class="{ 'is-on': layer.on }"
        :data-layer="layer.id"
        @transitionend.self="onLayerSettled($event, layer)"
      >
        <img :src="layer.image" alt="" draggable="false" :style="{ objectPosition: layer.pos }" />
        <video
          v-if="layer.video && !reduced && shell.animations"
          :src="layer.video"
          :style="{ objectPosition: layer.pos }"
          :class="{ 'is-playing': layer.playing && layer.settled }"
          :autoplay="!shell.motionPaused"
          muted
          loop
          playsinline
          @playing="layer.playing = true"
        ></video>
      </div>
    </div>
    <div class="lf-shade"></div>
  </div>
</template>

<script setup>
import { nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useShellStore } from '../stores/shellStore'
import { SCENES, sceneMedia } from '../js/scenes'
import { reducedMotion } from '../js/reveal'

const shell = useShellStore()
const reduced = reducedMotion()
const root = ref(null)
const layers = ref([])
let nextKey = 0
const timers = new Set()

function later(fn, ms) {
  const id = setTimeout(() => {
    timers.delete(id)
    fn()
  }, ms)
  timers.add(id)
}

function show(instant) {
  const scene = SCENES[shell.sceneIndex]
  const { image, video } = sceneMedia(scene, shell.theme)
  const layer = reactive({
    key: nextKey++,
    id: scene.id,
    image,
    video,
    pos: scene.pos || null,
    on: !!instant,
    // A visible video jitters while its layer's zoom-in runs: it waits until the zoom ends.
    settled: !!instant,
    playing: false
  })
  const old = layers.value.slice()
  layers.value.push(layer)
  if (reduced && old.length) return cutTo(layer)
  if (!instant) {
    requestAnimationFrame(() => requestAnimationFrame(() => (layer.on = true)))
    later(() => (layer.settled = true), 1500)
  }
  old.forEach((o) => {
    o.on = false
    later(() => (layers.value = layers.value.filter((l) => l !== o)), 800)
  })
}

/** Without a fade, the old picture stays under the new one until that one can be drawn. */
async function cutTo(layer) {
  layer.on = true
  layer.settled = true
  await nextTick()
  const image = root.value?.querySelector('.lf-scene-layer:last-child img')
  // A picture that cannot be read must not keep the old one there.
  await image?.decode().catch(() => {})
  if (layers.value.at(-1) === layer) layers.value = [layer]
}

function onLayerSettled(event, layer) {
  if (event.propertyName === 'transform' && layer.on) layer.settled = true
}

show(true)
watch(
  () => shell.sceneIndex,
  () => show(false)
)
watch(
  () => shell.theme,
  () => show(true)
)
watch(
  () => shell.motionPaused,
  (running) => {
    root.value?.querySelectorAll('video').forEach((v) => {
      if (running) v.pause()
      else v.play().catch(() => {})
    })
  }
)

onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>
