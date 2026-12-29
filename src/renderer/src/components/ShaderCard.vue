<template>
  <article
    class="ui-panel lsc shader-card"
    :class="{ 'is-active': isActive }"
    tabindex="0"
    @click="$emit('open-modal')"
    @keydown.enter.self="$emit('open-modal')"
  >
    <div class="lsc-cover">
      <img class="lsc-cover__bg" :src="iconUrl" alt="" />
      <img class="lsc-cover__icon" :src="iconUrl" :alt="title" @error="onImageError" />
      <span v-if="performanceTag" class="ui-tag lsc-perf" :class="`is-${performanceTag.type}`">
        {{ t(performanceTag.labelKey) }}
      </span>
      <span v-if="hasUpdate" class="lsc-flag is-update">{{
        t('shaders.badge.update_available')
      }}</span>
      <span v-else-if="isActive" class="lsc-flag is-active">{{ t('shaders.badge.active') }}</span>
      <span v-else-if="badge" class="lsc-flag">{{ badge }}</span>
      <span v-else-if="isInstalled" class="lsc-flag is-installed">{{
        t('shaders.badge.installed')
      }}</span>
    </div>

    <div class="lsc-body">
      <h3 class="lsc-name" :data-tip="title">{{ title }}</h3>
      <p class="lsc-desc">{{ description }}</p>

      <div v-if="downloadProgress !== undefined" class="ui-meter ui-meter--sm lsc-progress">
        <div class="ui-meter__cap">
          <span>{{ t('shaders.downloading') }}</span>
          <b>{{ Math.floor(downloadProgress * 100) }} %</b>
        </div>
        <div class="ui-bar"><i :style="{ width: `${downloadProgress * 100}%` }"></i></div>
      </div>

      <div v-else class="lsc-foot" @click.stop>
        <button
          v-if="hasUpdate"
          class="ui-btn ui-btn--primary ui-btn--sm"
          @click.stop="$emit('update')"
        >
          {{ t('shaders.update_now') }}
        </button>
        <button
          v-else-if="!isInstalled"
          class="ui-btn ui-btn--primary ui-btn--sm"
          @click.stop="$emit('install')"
        >
          {{ t('shaders.download') }}
        </button>
        <button
          v-else-if="!isActive"
          class="ui-btn ui-btn--ghost ui-btn--sm"
          @click.stop="$emit('activate')"
        >
          {{ t('shaders.activate') }}
        </button>
        <button
          v-else
          class="ui-btn ui-btn--primary ui-btn--sm lsc-on"
          :data-tip="t('shaders.deactivate')"
          @click.stop="$emit('deactivate')"
        >
          {{ t('shaders.active_check') }}
        </button>
        <span class="lsc-more">{{ t('shaders.details') }}</span>
      </div>
    </div>
  </article>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const props = defineProps({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  imageUrl: { type: String, default: '' },
  badge: { type: String, default: '' },
  categories: { type: Array, default: () => [] },
  isInstalled: { type: Boolean, default: false },
  isActive: { type: Boolean, default: false },
  hasUpdate: { type: Boolean, default: false },
  downloadProgress: { type: Number, default: undefined }
})

defineEmits(['install', 'activate', 'deactivate', 'delete', 'update', 'open-modal'])

const imageFailed = ref(false)
const fallbackImage = new URL('../../../../resources/img/bg/mainBG.webp', import.meta.url).href

const iconUrl = computed(() => {
  return imageFailed.value || !props.imageUrl ? fallbackImage : props.imageUrl
})

/**
 * Analyzes categories, title, and description to categorize GPU intensity.
 */
const performanceTag = computed(() => {
  const text =
    `${props.title} ${props.description} ${(props.categories || []).join(' ')}`.toLowerCase()

  if (
    text.includes('rtx') ||
    text.includes('ptgi') ||
    text.includes('path tracing') ||
    text.includes('voxel') ||
    text.includes('heavy') ||
    text.includes('ultra') ||
    text.includes('extreme')
  ) {
    return { labelKey: 'shaders.perf.heavy', type: 'heavy' }
  }

  if (
    text.includes('lite') ||
    text.includes('potato') ||
    text.includes('low') ||
    text.includes('fast') ||
    text.includes('performance') ||
    text.includes('vanilla')
  ) {
    return { labelKey: 'shaders.perf.fps', type: 'fps' }
  }

  return { labelKey: 'shaders.perf.balanced', type: 'medium' }
})

const onImageError = () => {
  imageFailed.value = true
}
</script>
