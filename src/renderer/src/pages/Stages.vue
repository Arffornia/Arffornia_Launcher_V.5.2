<template>
  <div class="ui-wrap lp lst">
    <div class="ui-sec-h" data-open>
      <div>
        <div class="ui-eyebrow">{{ t('stages.eyebrow') }}</div>
        <h2 class="ui-h2">{{ t('stages.title') }}</h2>
      </div>
      <a v-if="viewerUrl" class="ui-more" href="#" @click.prevent="openWebsite">{{
        t('stages.website')
      }}</a>
    </div>

    <div v-if="!viewerUrl" class="ui-empty lst-state" data-open>
      <span class="ui-hex"><img :src="stagesIcon" alt="" /></span>
      <h3 class="ui-h3">{{ t('stages.state.signed_out.title') }}</h3>
      <p>{{ t('stages.state.signed_out.text') }}</p>
      <button class="ui-btn ui-btn--primary ui-btn--sm" @click="userStore.login()">
        {{ t('stages.state.signed_out.action') }}
      </button>
    </div>

    <div v-else class="ui-panel lst-view" :data-state="status" data-open>
      <webview
        ref="viewer"
        class="lst-view__site"
        :class="{ 'is-hidden': status !== 'ready' }"
        :src="viewerUrl"
        :partition="SITE_VIEWER_PARTITION"
      ></webview>

      <div v-if="status === 'loading'" class="lst-view__over" aria-busy="true">
        <span class="lst-spinner" aria-hidden="true"></span>
        <span>{{ t('stages.loading') }}</span>
      </div>

      <div v-else-if="status !== 'ready'" class="ui-empty lst-view__over lst-state">
        <span class="ui-hex"><img :src="stagesIcon" alt="" /></span>
        <h3 class="ui-h3">{{ t(`stages.state.${status}.title`) }}</h3>
        <p>{{ t(`stages.state.${status}.text`) }}</p>
        <button class="ui-btn ui-btn--ghost ui-btn--sm" @click="retry">
          {{ t('stages.retry') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useUserStore } from '../stores/userStore'
import { useShellStore } from '../stores/shellStore'
import { currentEnvironment } from '../js/environment'
import { siteViewerUrl, loadFailure } from '../js/siteViewer'
import { SITE_VIEWER_PARTITION } from '../../../shared/endpoints'
import stagesIcon from '@res/img/icon/stages/stages-tree.svg'

const { t, locale } = useI18n()
const userStore = useUserStore()
const shell = useShellStore()

const viewer = ref(null)
const status = ref('loading')

const viewerUrl = computed(() =>
  siteViewerUrl(currentEnvironment().website, userStore.username, {
    locale: locale.value,
    theme: shell.theme
  })
)

const onStart = () => (status.value = 'loading')
const onNavigate = (event) => {
  const failure = loadFailure({ httpCode: event.httpResponseCode })
  if (failure) status.value = failure
}
const onFail = (event) => {
  if (!event.isMainFrame) return
  const failure = loadFailure({ netError: event.errorCode })
  if (failure) status.value = failure
}
const onStop = () => {
  if (status.value === 'loading') status.value = 'ready'
}

const EVENTS = {
  'did-start-loading': onStart,
  'did-navigate': onNavigate,
  'did-fail-load': onFail,
  'did-stop-loading': onStop
}

let attached = null
function bind(element) {
  if (attached === element) return
  unbind()
  attached = element
  if (!element) return
  for (const [name, listener] of Object.entries(EVENTS)) element.addEventListener(name, listener)
}
function unbind() {
  if (!attached) return
  for (const [name, listener] of Object.entries(EVENTS))
    attached.removeEventListener(name, listener)
  attached = null
}

function retry() {
  status.value = 'loading'
  viewer.value?.loadURL(viewerUrl.value)
}

function openWebsite() {
  const name = encodeURIComponent(userStore.username)
  window.api.openWebsite(`${currentEnvironment().website}/progression/${name}`)
}

watch(viewer, bind, { flush: 'post' })
onBeforeUnmount(unbind)
</script>
