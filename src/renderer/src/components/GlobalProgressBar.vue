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
const count = ref(null)
const retry = ref(null)

const handler = (data) => {
  progress.value = data.value
  stepName.value = data.stepName || ''
  count.value = data.count || null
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
  if (count.value) {
    const { kind, index, total, name } = count.value
    if (kind === 'mods') {
      return name
        ? t('progress.count.mod_named', { index, total, name })
        : t('progress.count.mods', { index, total })
    }
    return t('progress.count.files', { index, total })
  }
  // Step labels live in the locale files (progress.steps.<STEP_NAME>); main only sends the step name.
  const stepKey = `progress.steps.${stepName.value}`
  return te(stepKey) ? t(stepKey) : stepName.value
})

const overallStatusText = computed(() =>
  t('progress.status', { label: stepLabel.value, percent: Math.floor(progress.value * 100) })
)

const retryText = computed(() => {
  const { attempt, max, host } = retry.value
  return host
    ? t('progress.retrying', { host: t(hostLabelKey(host)), attempt, max })
    : t('progress.retrying_unknown_host', { attempt, max })
})
</script>
