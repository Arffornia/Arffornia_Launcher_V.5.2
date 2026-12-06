<template>
  <teleport to="body">
    <transition name="lc-fade">
      <div v-if="isOpen" class="lc-backdrop" @click.self="close">
        <div
          class="ui-panel lsm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="shader-modal-title"
        >
          <button
            class="arf-toast__close lsm-close"
            :data-tip="t('common.close')"
            :aria-label="t('common.close')"
            @click="close"
          >
            <svg viewBox="0 0 10 10">
              <path d="M1 0 5 4l4-4 1 1-4 4 4 4-1 1-4-4-4 4-1-1 4-4-4-4z" />
            </svg>
          </button>

          <div class="lsm-head">
            <img :src="iconUrl" class="lsm-icon" alt="" @error="onIconError" />
            <div>
              <div class="ui-eyebrow">{{ t('shaders.eyebrow') }}</div>
              <h2 id="shader-modal-title" class="ui-h3 lsm-title">{{ displayShader.title }}</h2>
              <p class="lsm-meta">
                {{ t('shaders.modal.by') }}
                <b>{{ displayShader.author || t('shaders.modal.unknown_author') }}</b>
                <span v-if="displayShader.downloads">
                  ·
                  {{
                    t('shaders.modal.downloads', { count: formatNumber(displayShader.downloads) })
                  }}</span
                >
                <span v-if="displayShader.followers">
                  ·
                  {{
                    t('shaders.modal.likes', { count: formatNumber(displayShader.followers) })
                  }}</span
                >
              </p>
            </div>
          </div>

          <div v-if="isLoadingDetails" class="lsm-preview lsm-loading">
            <span>{{ t('shaders.modal.loading_screenshots') }}</span>
          </div>
          <div v-else-if="galleryImages.length > 0" class="lsm-gallery">
            <div class="lsm-preview">
              <img :src="galleryImages[activeImageIndex]" alt="" @error="onPreviewError" />
              <button
                v-if="galleryImages.length > 1"
                class="lsm-arrow is-prev"
                :data-tip="t('shaders.modal.previous_image')"
                :aria-label="t('shaders.modal.previous_image')"
                @click="prevImage"
              >
                <svg viewBox="0 0 16 16"><path d="M10 3 5 8l5 5" /></svg>
              </button>
              <button
                v-if="galleryImages.length > 1"
                class="lsm-arrow is-next"
                :data-tip="t('shaders.modal.next_image')"
                :aria-label="t('shaders.modal.next_image')"
                @click="nextImage"
              >
                <svg viewBox="0 0 16 16"><path d="m6 3 5 5-5 5" /></svg>
              </button>
            </div>
            <div v-if="galleryImages.length > 1" class="lsm-thumbs">
              <button
                v-for="(img, idx) in galleryImages"
                :key="idx"
                :class="{ 'is-on': activeImageIndex === idx }"
                :aria-label="t('shaders.modal.image', { number: idx + 1 })"
                @click="activeImageIndex = idx"
              >
                <img :src="img" alt="" />
              </button>
            </div>
          </div>

          <h3 class="lsm-about">{{ t('shaders.modal.about') }}</h3>
          <p class="lsm-desc">{{ displayShader.description || displayShader.customDescription }}</p>

          <div class="lc-foot lsm-foot">
            <template v-if="isInstalled">
              <button class="ui-btn ui-btn--ghost ui-btn--sm lsm-danger" @click="$emit('delete')">
                {{ t('shaders.delete') }}
              </button>
              <button
                v-if="isActive"
                class="ui-btn ui-btn--ghost ui-btn--sm"
                @click="$emit('deactivate')"
              >
                {{ t('shaders.deactivate') }}
              </button>
              <button v-else class="ui-btn ui-btn--primary ui-btn--sm" @click="$emit('activate')">
                {{ t('shaders.activate') }}
              </button>
            </template>
            <template v-else>
              <div v-if="downloadProgress !== undefined" class="ui-meter lsm-progress">
                <div class="ui-meter__cap">
                  <span>{{ t('shaders.downloading') }}</span>
                  <b>{{ Math.floor(downloadProgress * 100) }} %</b>
                </div>
                <div class="ui-bar"><i :style="{ width: `${downloadProgress * 100}%` }"></i></div>
              </div>
              <button v-else class="ui-btn ui-btn--primary ui-btn--sm" @click="$emit('install')">
                {{ t('shaders.download') }}
              </button>
            </template>
          </div>
        </div>
      </div>
    </transition>
  </teleport>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { modrinthApi } from '../js/modrinthApi'

const { t, locale } = useI18n()

const props = defineProps({
  isOpen: { type: Boolean, default: false },
  shader: { type: Object, default: () => ({}) },
  isInstalled: { type: Boolean, default: false },
  isActive: { type: Boolean, default: false },
  downloadProgress: { type: Number, default: undefined }
})

const emit = defineEmits(['close', 'install', 'activate', 'deactivate', 'delete'])

const activeImageIndex = ref(0)
const iconFailed = ref(false)
const fullDetails = ref(null)
const isLoadingDetails = ref(false)

const fallbackImage = new URL('../../../../resources/img/bg/mainBG.webp', import.meta.url).href

const handleKeydown = (e) => {
  if (!props.isOpen) return
  if (e.key === 'ArrowLeft') prevImage()
  if (e.key === 'ArrowRight') nextImage()
  if (e.key === 'Escape') {
    e.preventDefault()
    close()
  }
}

onMounted(() => window.addEventListener('keydown', handleKeydown, true))
onUnmounted(() => window.removeEventListener('keydown', handleKeydown, true))

watch(
  () => props.isOpen,
  async (isOpen) => {
    if (isOpen && props.shader) {
      activeImageIndex.value = 0
      iconFailed.value = false
      fullDetails.value = null

      const projectId = props.shader.id || props.shader.project_id || props.shader.slug
      if (projectId) {
        isLoadingDetails.value = true
        try {
          const details = await modrinthApi.getProjectDetails(projectId)
          fullDetails.value = details
        } catch (err) {
          console.warn('[ShaderModal] Could not fetch detailed gallery:', err)
        } finally {
          isLoadingDetails.value = false
        }
      }
    }
  }
)

const displayShader = computed(() => ({
  ...props.shader,
  ...(fullDetails.value || {})
}))

const iconUrl = computed(() => {
  if (iconFailed.value || !displayShader.value?.icon_url) {
    return fallbackImage
  }
  return displayShader.value.icon_url
})

const galleryImages = computed(() => {
  const urls = []
  const target = displayShader.value

  if (target?.gallery && Array.isArray(target.gallery)) {
    target.gallery.forEach((item) => {
      if (typeof item === 'string' && item.startsWith('http')) {
        urls.push(item)
      } else if (item && typeof item === 'object' && item.url) {
        urls.push(item.url)
      }
    })
  }

  if (target?.featured_gallery && typeof target.featured_gallery === 'string') {
    if (!urls.includes(target.featured_gallery)) {
      urls.push(target.featured_gallery)
    }
  }

  if (urls.length === 0 && target?.icon_url) {
    urls.push(target.icon_url)
  }

  return urls
})

const nextImage = () => {
  if (galleryImages.value.length > 0) {
    activeImageIndex.value = (activeImageIndex.value + 1) % galleryImages.value.length
  }
}

const prevImage = () => {
  if (galleryImages.value.length > 0) {
    activeImageIndex.value =
      (activeImageIndex.value - 1 + galleryImages.value.length) % galleryImages.value.length
  }
}

const close = () => emit('close')
const onIconError = () => {
  iconFailed.value = true
}
const onPreviewError = () => {
  if (galleryImages.value.length > 0) {
    galleryImages.value[activeImageIndex.value] = fallbackImage
  }
}

const formatNumber = (num) =>
  !num ? '0' : new Intl.NumberFormat(locale.value, { notation: 'compact' }).format(num)
</script>
