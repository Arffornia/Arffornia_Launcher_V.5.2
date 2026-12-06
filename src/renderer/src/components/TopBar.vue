<template>
  <header class="lf-top">
    <SceneControls />
    <div class="lf-grp lf-links">
      <button
        class="lf-link"
        :data-tip="t('nav.website')"
        :aria-label="t('nav.website')"
        @click="openWebsite"
      >
        <img class="px" src="@res/img/icon/internet/globe.svg" alt="" />
      </button>
      <button
        class="lf-link"
        :data-tip="t('nav.discord')"
        :aria-label="t('nav.discord')"
        @click="openDiscord"
      >
        <img src="@res/img/icon/discord/discord.png" alt="" />
      </button>
      <span
        class="lf-link lf-srv"
        tabindex="0"
        :data-tip="serverTitle"
        role="img"
        :aria-label="serverTitle"
      >
        <img src="@res/img/icon/server/server.png" alt="" />
        <b v-if="server.state === 'open'" class="lf-srv__on"
          >{{ server.online }}<small>{{ t('server_status.of_max', { max: server.max }) }}</small></b
        >
        <b v-if="server.state === 'closed'" class="lf-srv__off">{{ t('server_status.closed') }}</b>
      </span>
    </div>
    <div class="lf-grp lf-grp--win">
      <button
        class="lf-win"
        :data-tip="t('frame.window.minimize')"
        :aria-label="t('frame.window.minimize')"
        @click="minimize"
      >
        <svg viewBox="0 0 16 16"><path d="M3 8.5h10" /></svg>
      </button>
      <button
        class="lf-win lf-win--x"
        :data-tip="t('frame.window.close')"
        :aria-label="t('frame.window.close')"
        @click="close"
      >
        <svg viewBox="0 0 16 16"><path d="m4 4 8 8M12 4l-8 8" /></svg>
      </button>
    </div>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import SceneControls from './SceneControls.vue'
import { useServerStore } from '../stores/serverStore'
import { currentEnvironment } from '../js/environment'

const { t } = useI18n()
const server = useServerStore()

const serverTitle = computed(() =>
  server.state === 'open'
    ? t('server_status.title_open', { online: server.online, max: server.max })
    : server.state === 'closed'
      ? t('server_status.title_closed')
      : t('server_status.title_unknown')
)

const openDiscord = () => window.api.openDiscord()
const openWebsite = () => window.api.openWebsite(currentEnvironment().website)
const minimize = () => window.api.minimizeWindow()
const close = () => window.api.closeWindow()
</script>
