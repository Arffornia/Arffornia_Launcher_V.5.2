<template>
  <div>
    <section class="lh-hero">
      <div class="lh-copy" data-open>
        <div class="ui-eyebrow">{{ t('home.hero.eyebrow') }}</div>
        <div class="lh-brand">
          <h1 class="lh-title">{{ t('home.hero.title') }}</h1>
          <span v-if="splash && !serverClosed" class="lh-splash" data-splash
            ><span class="lh-splash__text">{{ splash }}</span></span
          >
        </div>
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
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import HomeNews from '../components/home/HomeNews.vue'
import HomeShop from '../components/home/HomeShop.vue'
import HomeHalls from '../components/home/HomeHalls.vue'
import { useUserStore } from '../stores/userStore'
import { useShellStore } from '../stores/shellStore'
import { useServerStore } from '../stores/serverStore'
import { buildVersion } from '../../../shared/channel'

const { t, locale } = useI18n()
const userStore = useUserStore()
const shell = useShellStore()
const server = useServerStore()
const launcherVersion = buildVersion()

const splashes = ref(null)
const splash = computed(() => {
  const lines = splashes.value
  if (!lines) return ''
  const line = lines[locale.value] || lines.en || ''
  // French puts a space before these signs: unbreakable, or a wrapped line could start with one.
  return line.replace(/ (?=[!?:;»])/g, '\u00a0')
})

// The proxy draws a new MOTD entry on every ping, so each visit of Home gets its own line.
onMounted(async () => {
  try {
    splashes.value = await window.api.getServerSplash()
  } catch (err) {
    window.api.logger('warn', `Server splash unavailable: ${err}`)
  }
})

const serverClosed = computed(() => server.state === 'closed')
const playDisabled = computed(() => shell.gameRunning || serverClosed.value)
const playLabel = computed(() => {
  if (shell.gameStarting) return t('home.hero.starting')
  if (shell.gameRunning) return t('home.hero.running')
  if (serverClosed.value) return t('home.hero.closed')
  if (userStore.isSigningIn) return t('home.hero.signing_in')
  return t('home.hero.play')
})

let isWaitingForSignIn = false

async function playBtnEvent() {
  if (!userStore.isAuth) {
    const isFirstClick = !isWaitingForSignIn
    isWaitingForSignIn = true
    // While Microsoft's window is open, another click only brings it to the front.
    await userStore.login()
    if (!isFirstClick) return
    isWaitingForSignIn = false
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
