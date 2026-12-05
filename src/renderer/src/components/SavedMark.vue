<template>
  <span class="ls-saved" :class="{ 'is-on': on }" role="status">
    <template v-if="on">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3 8.5 3 3 7-7" /></svg>
      {{ t('settings.saved') }}
    </template>
  </span>
</template>

<script setup>
import { useI18n } from 'vue-i18n'

defineProps({ on: { type: Boolean, default: false } })

const { t } = useI18n()
</script>
