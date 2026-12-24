<template>
  <div class="lf-grp lf-scene" role="group" :aria-label="t('frame.scene.group')">
    <button
      class="lf-ico"
      data-bg="prev"
      :data-tip="t('frame.scene.prev')"
      :aria-label="t('frame.scene.prev')"
      @click="shell.prevScene()"
    >
      <svg viewBox="0 0 16 16"><path d="M10 3 5 8l5 5" /></svg>
    </button>
    <span class="lf-scene__name" :class="{ 'is-swapping': swapping }">{{ name }}</span>
    <button
      class="lf-ico"
      data-bg="next"
      :data-tip="t('frame.scene.next')"
      :aria-label="t('frame.scene.next')"
      @click="shell.nextScene()"
    >
      <svg viewBox="0 0 16 16"><path d="m6 3 5 5-5 5" /></svg>
    </button>
    <span class="lf-grp__sep"></span>
    <button
      class="lf-ico"
      data-bg="auto"
      :data-tip="t('frame.scene.slideshow')"
      :aria-label="t('frame.scene.slideshow')"
      :aria-pressed="String(shell.slideshow)"
      @click="shell.setSlideshow(!shell.slideshow)"
    >
      <svg class="i-play" viewBox="0 0 16 16"><path d="M5 3v10l8-5z" class="fill" /></svg>
      <svg class="i-pause" viewBox="0 0 16 16">
        <path d="M5 3h2v10H5zM9 3h2v10H9z" class="fill" />
      </svg>
    </button>
    <button
      v-if="exit"
      class="lf-ico"
      data-bg="exit"
      :data-tip="t('frame.scene.exit')"
      :aria-label="t('frame.scene.exit')"
      @click="shell.fullscreen = false"
    >
      <svg viewBox="0 0 16 16">
        <path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5" />
      </svg>
    </button>
    <button
      v-else
      class="lf-ico"
      data-bg="full"
      :data-tip="t('frame.scene.fullscreen')"
      :aria-label="t('frame.scene.fullscreen')"
      @click="shell.fullscreen = true"
    >
      <svg viewBox="0 0 16 16">
        <path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" />
      </svg>
    </button>
    <i
      :key="shell.slideTick"
      class="lf-scene__bar"
      :class="{ 'is-running': shell.slideRunning }"
      :style="{ '--slide-ms': `${SLIDE_INTERVAL_MS}ms` }"
    ></i>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { SLIDE_INTERVAL_MS, useShellStore } from '../stores/shellStore'
import { SCENES } from '../js/scenes'

defineProps({ exit: { type: Boolean, default: false } })

const { t } = useI18n()
const shell = useShellStore()
const shownIndex = ref(shell.sceneIndex)
const swapping = ref(false)
const names = computed(() => ({
  line: t('scenes.line'),
  beehive: t('scenes.beehive'),
  kiln: t('scenes.kiln'),
  mill: t('scenes.mill'),
  workshop: t('scenes.workshop')
}))
const name = computed(() => names.value[SCENES[shownIndex.value].id])
let timer = null

watch(
  () => shell.sceneIndex,
  (index) => {
    swapping.value = true
    clearTimeout(timer)
    timer = setTimeout(() => {
      shownIndex.value = index
      swapping.value = false
    }, 150)
  }
)
onBeforeUnmount(() => clearTimeout(timer))
</script>
