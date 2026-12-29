<template>
  <aside class="cap" :aria-label="t('scene_caption.label')">
    <div
      v-for="(caption, index) in captions"
      :key="caption.id"
      class="cap__scene"
      :class="{ 'is-on': index === shell.sceneIndex }"
    >
      <McPlayer
        v-if="caption.owner"
        class="cap__head"
        :uuid="caption.owner.uuid ?? null"
        :name="caption.owner.name"
        :px="4"
      />
      <PxIcon v-else class="cap__head cap__mark" :name="caption.icon" />
      <div class="cap__body">
        <b class="cap__title">{{ t(`scenes.${caption.id}`) }}</b>
        <span v-if="caption.byline" class="cap__by">{{ caption.byline }}</span>
        <p class="cap__text">{{ caption.text }}</p>
      </div>
    </div>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import McPlayer from './McPlayer.vue'
import PxIcon from './PxIcon.vue'
import { useShellStore } from '../stores/shellStore'
import { SCENES } from '../js/scenes'
import { localized } from '../i18n/localized'

const { t, locale } = useI18n()
const shell = useShellStore()

const captions = computed(() =>
  SCENES.map(({ id, icon, caption: { owner, credit, text } }) => ({
    id,
    icon,
    owner,
    byline: owner
      ? t('scene_caption.base_of', { name: owner.name })
      : localized(credit, locale.value),
    text: localized(text, locale.value)
  }))
)
</script>
