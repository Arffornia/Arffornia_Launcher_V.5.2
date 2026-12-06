<template>
  <div :class="['ui-meter', size && `ui-meter--${size}`]">
    <div class="ui-meter__cap">
      <span>{{ label }}</span><b>{{ reading }}</b>
    </div>
    <div
      class="ui-bar"
      role="progressbar"
      :aria-label="label"
      aria-valuemin="0"
      :aria-valuemax="max"
      :aria-valuenow="Math.min(current, max)"
      :aria-valuetext="reading"
    >
      <i :style="{ width: `${percent}%` }"></i>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatNumber } from '../../js/format'

const props = defineProps({
  current: { type: Number, required: true },
  max: { type: Number, required: true },
  label: { type: String, required: true },
  value: { type: String, default: null },
  size: { type: String, default: null }
})
const { locale } = useI18n()
const percent = computed(() =>
  props.max > 0
    ? Math.round(Math.max(0, Math.min(100, (props.current / props.max) * 100)) * 100) / 100
    : 0
)
const reading = computed(
  () =>
    props.value ??
    `${formatNumber(props.current, locale.value)} / ${formatNumber(props.max, locale.value)}`
)
</script>
