<template>
  <span
    :class="['badge', `badge--${badge.tier}`, `badge--${size}`, { 'is-locked': !badge.earned }]"
    v-bind="decorative ? { 'aria-hidden': 'true' } : { role: 'img', 'aria-label': label }"
  >
    <span class="badge__face">
      <span v-if="badge.masked" class="badge__q" aria-hidden="true">?</span>
      <img v-else :src="badge.icon" alt="" width="32" height="32" loading="lazy" decoding="async" />
    </span>
  </span>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps({
  badge: { type: Object, required: true },
  size: { type: String, default: 'md' },
  decorative: { type: Boolean, default: false }
})
const { t } = useI18n()
const label = computed(
  () =>
    `${props.badge.masked ? t('profile.badges.hidden_name') : props.badge.name} · ${t(`profile.badges.tiers.${props.badge.tier}`)}`
)
</script>
