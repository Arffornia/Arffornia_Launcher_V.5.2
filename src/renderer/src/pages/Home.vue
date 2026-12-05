<template>
  <div>
    <section class="lh-hero">
      <div class="lh-copy" data-open>
        <div class="ui-eyebrow">{{ t('home.hero.eyebrow') }}</div>
        <h1 class="lh-title">{{ t('home.hero.title') }}</h1>
        <button class="lb-play lb-D" :disabled="playDisabled" @click="playBtnEvent">
          <span class="lb-D__face">
            <svg viewBox="0 0 16 16"><path d="M5 3v10l8-5z" class="fill" /></svg>
            <span>{{ playLabel }}</span>
          </span>
        </button>
      </div>
    </section>

    <div class="lh-body">
      <HomeNews />
      <HomeShop />
      <HomeHalls />
      <footer v-rv class="lh-foot" data-rv>
        <span>{{ t('home.footer.version', { version: launcherVersion }) }}</span>
        <span>{{ t('home.footer.disclaimer') }}</span>
      </footer>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import HomeNews from '../components/home/HomeNews.vue'
import HomeShop from '../components/home/HomeShop.vue'
import HomeHalls from '../components/home/HomeHalls.vue'
import { useUserStore } from '../stores/userStore'
import { useShellStore } from '../stores/shellStore'
import { useServerStore } from '../stores/serverStore'
import { buildVersion } from '../../../shared/channel'

const { t } = useI18n()
const userStore = useUserStore()
const shell = useShellStore()
const server = useServerStore()
const launcherVersion = buildVersion()

const serverClosed = computed(() => server.state === 'closed')
const playDisabled = computed(() => shell.gameRunning || serverClosed.value)
const playLabel = computed(() => {
  if (shell.gameRunning) return t('home.hero.running')
  if (serverClosed.value) return t('home.hero.closed')
  return t('home.hero.play')
})

async function playBtnEvent() {
  if (!userStore.isAuth) {
    await userStore.login()
    if (!userStore.isAuth) {
      return
    }
  }

  window.api
    .launchMC()
    .then(() => {
      window.api.logger('info', `Minecraft launch command sent.`)
    })
    .catch((err) => {
      window.api.logger('error', `Failed to launch Minecraft: ${err}`)
    })
}
</script>
