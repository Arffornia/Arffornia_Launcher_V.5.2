<template>
  <aside
    v-if="caption"
    class="cap"
    :class="{ 'is-away': !visible, 'is-open': expanded }"
    :aria-label="t('scene_caption.label')"
    @mouseenter="setHovered(true)"
    @mouseleave="setHovered(false)"
    @focusin="setFocused($event.target.matches(':focus-visible'))"
    @focusout="setFocused(false)"
  >
    <McPlayer
      v-if="caption.owner"
      class="cap__head"
      :uuid="caption.owner.uuid ?? null"
      :name="caption.owner.name"
      :px="expanded ? 4 : 3"
    />
    <PxIcon v-else class="cap__head cap__mark" :name="scene.icon" />
    <div class="cap__body">
      <b class="cap__title">{{ title }}</b>
      <span v-if="expanded && byline" class="cap__by">{{ byline }}</span>
      <p v-if="expanded && text" class="cap__text">{{ text }}</p>
    </div>
    <button
      v-if="hasDetails"
      type="button"
      class="cap__pin"
      :aria-expanded="String(expanded)"
      :aria-pressed="String(pinned)"
      :aria-label="pinned ? t('scene_caption.unpin') : t('scene_caption.pin')"
      :data-tip="pinned ? t('scene_caption.unpin') : t('scene_caption.pin')"
      @click="togglePinned"
    >
      <span aria-hidden="true">{{ pinned ? '−' : 'i' }}</span>
    </button>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import McPlayer from './McPlayer.vue'
import PxIcon from './PxIcon.vue'
import { useShellStore } from '../stores/shellStore'
import { SCENES } from '../js/scenes'
import { useSceneCaption } from '../js/sceneCaption'
import { reducedMotion } from '../js/reveal'
import { localized } from '../i18n/localized'

const { t, locale } = useI18n()
const shell = useShellStore()
const { shown, visible, open, pinned, setHovered, setFocused, togglePinned } = useSceneCaption(
  () => shell.sceneIndex,
  { instant: () => !shell.animations || reducedMotion() }
)

const scene = computed(() => SCENES[shown.value])
const caption = computed(() => scene.value.caption)
const title = computed(() => t(`scenes.${scene.value.id}`))
const byline = computed(() => {
  const { owner, credit } = caption.value
  if (owner) return t('scene_caption.base_of', { name: owner.name })
  return localized(credit, locale.value)
})
const text = computed(() => localized(caption.value.text, locale.value))
const hasDetails = computed(() => Boolean(byline.value || text.value))
const expanded = computed(() => open.value && hasDetails.value)
</script>
