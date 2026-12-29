<template>
  <div
    class="lf"
    :class="{
      'is-opening': opening,
      'is-scrolled': scrolled,
      'is-full': shell.fullscreen,
      'is-idle': idle,
      'is-paused': shell.motionPaused,
      'is-still': !shell.animations,
      'rv-wait': revealsOn && shell.animations
    }"
    :data-cur="current"
    :data-server="server.state === 'closed' ? 'closed' : 'open'"
    @mousemove="wake"
  >
    <BackgroundScenes />

    <nav class="lf-rail" :aria-label="t('nav.label')">
      <div class="lf-nav lf-nav--top">
        <router-link
          v-if="userStore.isAuth && userStore.username"
          class="lf-nav__it"
          :to="`/profile/${userStore.username}`"
          active-class=""
          exact-active-class="is-on"
          :data-tip="t('nav.profile_title')"
          data-tip-side="right"
          :aria-label="t('nav.profile_title')"
        >
          <span class="lf-tile lf-tile--me">
            <McPlayer class="lf-me__head" :name="userStore.username" :px="3" />
          </span>
          <small>{{ t('nav.profile') }}</small>
        </router-link>
        <a
          v-else
          class="lf-nav__it"
          href="#"
          :data-tip="t('nav.login')"
          data-tip-side="right"
          :aria-label="t('nav.login')"
          @click.prevent="userStore.login"
        >
          <span class="lf-tile lf-tile--me">
            <McPlayer class="lf-me__head" :px="3" />
          </span>
          <small>{{ t('nav.profile') }}</small>
        </a>
      </div>
      <div class="lf-nav">
        <router-link
          v-for="item in navItems"
          :key="item.to"
          class="lf-nav__it"
          :to="item.to"
          active-class=""
          exact-active-class="is-on"
        >
          <span class="lf-tile">
            <img :class="{ iso: item.iso }" :src="item.icon" alt="" />
            <b v-if="item.badge" class="lf-badge">{{ item.badge }}</b>
          </span>
          <small>{{ item.label }}</small>
        </router-link>
      </div>
      <div class="lf-nav lf-nav--bottom">
        <router-link class="lf-nav__it" to="/settings" active-class="" exact-active-class="is-on">
          <span class="lf-tile"><img src="@res/img/icon/settings/labour-day.png" alt="" /></span>
          <small>{{ t('nav.settings') }}</small>
        </router-link>
      </div>
    </nav>

    <SceneCaption />
    <TopBar />

    <div ref="scroll" class="lf-scroll" @scroll.passive="onScroll">
      <router-view v-slot="{ Component, route: shown }">
        <transition
          mode="out-in"
          leave-active-class="is-leaving"
          enter-active-class="is-entering"
          :duration="{ enter: 600, leave: 120 }"
          @after-leave="onPageSwap"
        >
          <div :key="shown.path" class="lf-page">
            <component :is="Component" />
          </div>
        </transition>
      </router-view>
    </div>

    <div class="lf-full" :aria-label="t('frame.scene.fullscreen')">
      <SceneControls class="lf-full__bar" exit />
      <p class="lf-full__hint">{{ t('frame.scene.hint') }}</p>
    </div>

    <NotificationContainer v-if="current !== 'notifs'" />
    <CrashReportModal />
    <GlobalProgressBar />
    <TipLayer />
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import BackgroundScenes from './BackgroundScenes.vue'
import TopBar from './TopBar.vue'
import SceneCaption from './SceneCaption.vue'
import SceneControls from './SceneControls.vue'
import McPlayer from './McPlayer.vue'
import NotificationContainer from './NotificationContainer.vue'
import CrashReportModal from './CrashReportModal.vue'
import GlobalProgressBar from './GlobalProgressBar.vue'
import TipLayer from './TipLayer.vue'
import { useUserStore } from '../stores/userStore'
import { useNotificationStore } from '../stores/notificationStore'
import { useShellStore } from '../stores/shellStore'
import { useServerStore } from '../stores/serverStore'
import { reducedMotion, startReveals } from '../js/reveal'
import homeIcon from '@res/img/Crafting_Table.png'
import stagesIcon from '@res/img/icon/stages/stages-tree.svg'
import shaderIcon from '@res/img/icon/shader/shader.png'
import lanternIcon from '@res/img/icon/lantern/lantern_lit.png'

const IDLE_MS = 2500
const OPENING_MS = 1000

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const notificationStore = useNotificationStore()
const shell = useShellStore()
const server = useServerStore()

// The game or an install is over: the server may have opened or closed since the last poll.
watch(
  () => shell.gameRunning,
  (isRunning) => isRunning || server.refresh()
)

const navItems = computed(() => [
  { to: '/', icon: homeIcon, label: t('nav.home') },
  { to: '/stages', icon: stagesIcon, label: t('nav.stages') },
  { to: '/shaders', icon: shaderIcon, label: t('nav.shaders') },
  {
    to: '/notification',
    icon: lanternIcon,
    iso: true,
    label: t('nav.notifications'),
    badge: notificationStore.notifications.length || null
  }
])

const current = computed(() => route.name || 'home')
const scroll = ref(null)
const scrolled = ref(false)
const opening = ref(true)
const idle = ref(false)
const revealsOn = !reducedMotion()
let idleTimer = null
let stopReveals = () => {}
let colorScheme = null

function onScroll() {
  scrolled.value = scroll.value.scrollTop > 40
}

function onPageSwap() {
  scroll.value.scrollTop = 0
  onScroll()
}

function wake() {
  idle.value = false
  clearTimeout(idleTimer)
  if (shell.fullscreen) idleTimer = setTimeout(() => (idle.value = true), IDLE_MS)
}

watch(
  () => shell.fullscreen,
  () => wake()
)

watch(
  () => shell.theme,
  (theme) => (document.documentElement.dataset.theme = theme),
  { immediate: true }
)

const syncColorScheme = () => (shell.systemLight = colorScheme.matches)

function handleKeydown(event) {
  if (event.defaultPrevented) return
  if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return
  // The Paliers tree has its own keys: arrows walk the graph. An Escape it did not use goes back.
  if (event.key !== 'Escape' && event.target.closest?.('.arf-pg')) return
  if (event.key === 'Escape') {
    if (shell.fullscreen) shell.fullscreen = false
    else router.back()
  } else if (event.key === 'f' || event.key === 'F') {
    shell.fullscreen = !shell.fullscreen
  } else if (!shell.fullscreen) {
    return
  } else if (event.key === 'ArrowLeft') {
    shell.prevScene()
  } else if (event.key === 'ArrowRight') {
    shell.nextScene()
  } else if (event.key === ' ') {
    event.preventDefault()
    shell.setSlideshow(!shell.slideshow)
  }
  wake()
}

onMounted(() => {
  userStore.loginNoReAsk()

  // The main process sends translation keys + params, never display strings.
  window.api.addNotification((messageKey, type, params, options) => {
    notificationStore.addNotification(messageKey, type, params, options)
  })

  colorScheme = matchMedia('(prefers-color-scheme: light)')
  syncColorScheme()
  colorScheme.addEventListener('change', syncColorScheme)

  shell.loadPreferences()
  shell.watchGameState()
  shell.watchInterfaceSize()
  shell.restartSlideshow()
  server.startPolling()
  stopReveals = startReveals(scroll.value)
  setTimeout(() => (opening.value = false), OPENING_MS)

  window.addEventListener('keydown', handleKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown)
  colorScheme?.removeEventListener('change', syncColorScheme)
  clearTimeout(idleTimer)
  stopReveals()
  shell.stop()
  server.stopPolling()
})
</script>
