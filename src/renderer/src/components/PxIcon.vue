<template>
  <svg
    class="ui-px"
    viewBox="0 0 16 16"
    shape-rendering="crispEdges"
    aria-hidden="true"
    focusable="false"
  >
    <path v-for="([fill, d], i) in layers" :key="i" :fill="fill" :d="d" />
  </svg>
</template>

<script setup>
import { computed } from 'vue'
import { PIXEL_ICONS } from '../js/pixelIcons'
import { SCENE_ICONS } from '../js/sceneIcons'

const props = defineProps({ name: { type: String, required: true } })
const layers = computed(() => PIXEL_ICONS[props.name] ?? SCENE_ICONS[props.name] ?? [])
</script>
