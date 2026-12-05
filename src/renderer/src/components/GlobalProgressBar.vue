<template>
  <transition name="lg-slide" appear>
    <div
      v-if="retry || (progress > 0 && progress < 1)"
      class="progress-container lg"
      :class="{ 'is-retry': retry }"
      role="progressbar"
      :aria-valuenow="Math.floor(progress * 100)"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuetext="retry ? retryText : overallStatusText"
    >
      <div class="lg-cap">
        <span class="lg-step">{{ retry ? retryText : stepLabel }}</span>
        <span v-if="modStatusText" class="mod-status">{{ modStatusText }}</span>
        <b v-if="!retry">{{ Math.floor(progress * 100) }} %</b>
      </div>
      <div class="ui-bar lg-bar"><i :style="{ width: progress * 100 + '%' }"></i></div>
    </div>
  </transition>
</template>

<script setup>
import { ref, onMounted, onBeforeUnmount, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { hostLabelKey } from '../../../shared/hostLabels'

const { t, te } = useI18n()

const progress = ref(0)
const stepName = ref('')
const modName = ref('')
const modIndex = ref(0)
const totalMods = ref(0)
const retry = ref(null)

const handler = (data) => {
  progress.value = data.value
  stepName.value = data.stepName || ''
  modName.value = data.modName || ''
  modIndex.value = data.modIndex || 0
  totalMods.value = data.totalMods || 0
  retry.value = data.retry || null
}

let unsubscribe = null

onMounted(() => {
  unsubscribe = window.api.onGlobalProgress(handler)
})

onBeforeUnmount(() => {
  unsubscribe?.()
})

const stepLabel = computed(() => {
  const stepKey = `progress.steps.${stepName.value}`
  return te(stepKey) ? t(stepKey) : stepName.value
})

const overallStatusText = computed(() => {
  // Step labels live in the locale files (progress.steps.<STEP_NAME>); main only sends the step name.
  const stepKey = `progress.steps.${stepName.value}`
  const label = te(stepKey) ? t(stepKey) : stepName.value
  return t('progress.status', { label, percent: Math.floor(progress.value * 100) })
})

const retryText = computed(() => {
  const { attempt, max, host } = retry.value
  return host
    ? t('progress.retrying', { host: t(hostLabelKey(host)), attempt, max })
    : t('progress.retrying_unknown_host', { attempt, max })
})

const modStatusText = computed(() => {
  if (modName.value && totalMods.value > 0) {
    return t('progress.mod', { name: modName.value, index: modIndex.value, total: totalMods.value })
  }
  return ''
})
</script>
