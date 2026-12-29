<template>
  <article
    :class="['badge-card', badge.earned ? 'is-earned' : 'is-locked']"
    :data-badge="badge.id"
    :data-earned="badge.earned ? 1 : 0"
  >
    <BadgeMedal :badge="badge" decorative />
    <div class="badge-card__body">
      <h3 class="badge-card__name">
        <a v-if="linked" :href="badgeUrl" :data-tip="t('profile.leaves')" @click.prevent="open">{{
          badge.name
        }}</a>
        <template v-else>{{
          badge.masked ? t('profile.badges.hidden_name') : badge.name
        }}</template>
      </h3>
      <p class="badge-card__desc">
        {{ badge.masked ? badge.hint || t('profile.badges.hidden_hint') : badge.description }}
      </p>
      <p class="badge-card__meta">
        <span :class="['badge-tier', `badge-tier--${badge.tier}`]"
          >{{ t(`profile.badges.tiers.${badge.tier}`)
          }}{{ badge.series ? ` ${roman(badge.level)}` : '' }}</span
        >
        <span>{{ t('profile.badges.points', badge.points) }}</span>
        <span
          v-if="badge.band"
          :class="['badge-band', `badge-band--${badge.band}`]"
          :data-tip="t('profile.badges.share', { value: badge.share_label })"
          >{{ t(`profile.badges.bands.${badge.band}`) }} · {{ badge.share_label }}</span
        >
        <span v-if="badge.unlocked_at">{{ formatLongDate(badge.unlocked_at, locale) }}</span>
      </p>
      <p v-if="badge.retired" class="badge-card__note">
        {{
          badge.window
            ? t('profile.badges.retired_dated', windowDates)
            : t('profile.badges.retired')
        }}
      </p>
      <p v-else-if="badge.window" class="badge-card__note">
        {{ t('profile.badges.window', windowDates) }}
      </p>
      <ProgressMeter
        v-if="badge.progress"
        size="sm"
        :current="badge.progress.value"
        :max="badge.progress.target"
        :label="
          badge.earned
            ? t('profile.badges.next_level', { level: roman(badge.next_level) })
            : t('profile.badges.progress')
        "
      />
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import BadgeMedal from './BadgeMedal.vue'
import ProgressMeter from './ProgressMeter.vue'
import { formatLongDate, roman } from '../../js/profileView'
import { currentEnvironment } from '../../js/environment'

const props = defineProps({ badge: { type: Object, required: true } })
const { t, locale } = useI18n()

const linked = computed(() => !props.badge.masked && props.badge.visibility !== 'secret')
const badgeUrl = computed(
  () => `${currentEnvironment().website}/badges/${encodeURIComponent(props.badge.id)}`
)
const windowDates = computed(() => ({
  from: formatLongDate(props.badge.window?.from, locale.value),
  until: formatLongDate(props.badge.window?.until, locale.value)
}))

function open() {
  window.api.openWebsite(badgeUrl.value)
}
</script>
