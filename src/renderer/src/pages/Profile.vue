<template>
  <div class="ui-wrap lp lpf">
    <div class="ui-sec-h" data-open>
      <div>
        <div class="ui-eyebrow">{{ own ? t('profile.eyebrow_own') : t('profile.eyebrow') }}</div>
        <h2 class="ui-h2 lpf__name">{{ username || t('profile.unknown') }}</h2>
      </div>
      <a v-if="profile" class="ui-more" href="#" @click.prevent="openWebsite">{{
        t('profile.website')
      }}</a>
    </div>

    <div class="lpf-grid">
      <section class="ui-panel lpf-stage" data-open>
        <canvas
          v-show="viewer3d"
          ref="canvas"
          class="lpf-skin"
          :aria-label="t('profile.skin')"
        ></canvas>
        <McPlayer
          v-if="!viewer3d"
          class="lpf-skin--css"
          pose="body"
          :uuid="profile?.uuid || null"
          :name="username || undefined"
          :px="7"
        />
        <i class="lpf-stage__pool"></i>
        <p class="lpf-stage__hint">{{ viewer3d ? t('profile.drag') : '' }}</p>
      </section>

      <div class="lpf-side">
        <div v-if="status === 'ready'" class="lpf-tiles">
          <div class="ui-panel ui-tile" data-open>
            <span class="ui-tile__label">{{ t('profile.streak') }}</span>
            <span class="ui-tile__value lpf-streak">
              {{ profile.day_streak ?? 0 }}
              <img :src="profile.day_streak ? firesImg : noFiresImg" alt="" />
            </span>
            <span class="ui-tile__unit">{{ t('profile.streak_unit') }}</span>
          </div>
          <div class="ui-panel ui-tile" data-open>
            <span class="ui-tile__label">{{ t('profile.votes') }}</span>
            <span class="ui-tile__value">{{ formatNumber(profile.vote_count ?? 0, locale) }}</span>
            <span class="ui-tile__unit">{{ t('profile.votes_unit') }}</span>
          </div>
          <div class="ui-panel ui-tile lpf-tile--wide" data-open>
            <span class="ui-tile__label">{{ t('profile.grade') }}</span>
            <span class="lpf-grade">{{ gradeLabel }}</span>
          </div>
        </div>

        <div v-else-if="status === 'loading'" class="lpf-tiles" aria-busy="true">
          <div class="ui-panel ui-tile lst-skel lpf-skel"></div>
          <div class="ui-panel ui-tile lst-skel lpf-skel"></div>
        </div>

        <div v-else class="ui-panel ui-empty lpf-empty" data-open>
          <span class="ui-hex"><img :src="steveHead" alt="" /></span>
          <p>{{ t(`profile.state.${status}`) }}</p>
          <button v-if="status === 'error'" class="ui-btn ui-btn--ghost ui-btn--sm" @click="load">
            {{ t('profile.retry') }}
          </button>
        </div>

        <router-link v-if="own" class="ui-panel ui-panel--lines lpf-go" to="/stages" data-open>
          <img :src="stagesIcon" alt="" />
          <span>
            <b>{{ t('profile.stages_title') }}</b>
            <small>{{ t('profile.stages_text') }}</small>
          </span>
          <i aria-hidden="true">{{ ARROW }}</i>
        </router-link>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import * as skinview3d from 'skinview3d'
import McPlayer from '../components/McPlayer.vue'
import { useUserStore } from '../stores/userStore'
import { useShellStore } from '../stores/shellStore'
import { NotFoundError, fetchProfileByName } from '../js/arfforniaApi'
import { currentEnvironment } from '../js/environment'
import { formatNumber } from '../js/format'
import { skinUrl } from '../js/mcSkin'
import firesImg from '@res/img/icon/fire/fires.png'
import noFiresImg from '@res/img/icon/fire/no-fires.png'
import steveHead from '@res/img/steve_head.png'
import stagesIcon from '@res/img/icon/stages/stages-tree.svg'

const ARROW = '→'
const { t, te, locale } = useI18n()
const route = useRoute()
const userStore = useUserStore()
const shell = useShellStore()

const username = computed(() => route.params.username || userStore.username || '')
const own = computed(() => !!userStore.username && username.value === userStore.username)
const profile = ref(null)
const status = ref('loading')
const canvas = ref(null)
const viewer3d = ref(false)
let viewer = null

const gradeLabel = computed(() => {
  const grade = String(profile.value?.grade || '')
  if (!grade) return '-'
  return te(`profile.grades.${grade}`) ? t(`profile.grades.${grade}`) : grade
})

let loadId = 0
async function load() {
  const id = ++loadId
  profile.value = null
  if (!username.value) {
    status.value = 'signed_out'
    return
  }
  status.value = 'loading'
  try {
    const data = await fetchProfileByName(username.value)
    if (id !== loadId) return
    profile.value = data
    status.value = 'ready'
  } catch (error) {
    if (id !== loadId) return
    status.value = error instanceof NotFoundError ? 'not_found' : 'error'
    if (status.value === 'error')
      window.api.logger('error', `Failed to fetch the profile: ${error}`)
  }
  showSkin()
}

function showSkin() {
  const url = skinUrl(profile.value?.uuid, username.value || 'MHF_Steve')
  try {
    viewer ??= new skinview3d.SkinViewer({ canvas: canvas.value, width: 300, height: 400 })
    viewer.loadSkin(url).catch(() => viewer?.loadSkin(skinUrl(null, 'MHF_Steve')))
    viewer.zoom = 0.85
    viewer.playerObject.rotation.y = -0.45
    viewer.animation = shell.animations ? new skinview3d.WalkingAnimation() : null
    if (viewer.animation) viewer.animation.speed = 0.5
    viewer.controls.enableZoom = false
    viewer3d.value = true
  } catch (error) {
    // No WebGL (old GPU, disabled hardware acceleration, headless CI): the CSS player stands in.
    window.api.logger('warn', `Skin viewer unavailable: ${error}`)
    viewer3d.value = false
  }
}

function openWebsite() {
  window.api.openWebsite(
    `${currentEnvironment().website}/profile/${encodeURIComponent(username.value)}`
  )
}

watch(username, load)
watch(
  () => shell.animations,
  (on) => {
    if (!viewer) return
    viewer.animation = on ? new skinview3d.WalkingAnimation() : null
    if (viewer.animation) viewer.animation.speed = 0.5
  }
)
onMounted(load)
onBeforeUnmount(() => {
  viewer?.dispose()
  viewer = null
})
</script>
