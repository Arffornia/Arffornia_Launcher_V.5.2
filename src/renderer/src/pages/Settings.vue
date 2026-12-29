<template>
  <div class="ui-wrap lp ls">
    <div class="ui-sec-h" data-open>
      <div>
        <div class="ui-eyebrow">{{ t('settings.eyebrow') }}</div>
        <h2 id="page-title" class="ui-h2">{{ t('settings.title') }}</h2>
      </div>
      <p class="ls-autosave">{{ t('settings.autosave') }}</p>
    </div>

    <nav class="ls-jump" data-open :aria-label="t('settings.jump')">
      <button
        v-for="group in groups"
        :key="group.id"
        class="ui-chip"
        :aria-pressed="String(activeGroup === group.id)"
        @click="jump(group.id)"
      >
        {{ group.label }}
      </button>
    </nav>

    <div class="lp-grid">
      <section id="set-game" class="ui-panel lp-card" data-open aria-labelledby="set-game-h">
        <h3 id="set-game-h" class="ui-h3">{{ t('settings.game.title') }}</h3>

        <div class="lp-row">
          <label class="lp-row__txt" for="ram-select">
            {{ t('settings.game.ram') }}
            <small>{{ ramHint }}</small>
          </label>
          <span class="lp-row__ctl">
            <SavedMark :on="flash === 'ram'" />
            <select
              v-if="ramOptions.length"
              id="ram-select"
              v-model.number="selectedRAM"
              class="lp-select"
              @change="saveRam"
            >
              <option v-for="ram in ramOptions" :key="ram" :value="ram">
                {{
                  ram === recommendedRAM
                    ? t('settings.game.ram_recommended', { amount: ram })
                    : t('settings.game.ram_value', { amount: ram })
                }}
              </option>
            </select>
          </span>
        </div>
        <div v-if="totalRAM" class="ls-ram" aria-hidden="true">
          <div class="ui-bar"><i :style="{ width: `${ramShare}%` }"></i></div>
          <span>{{ t('settings.game.ram_share', { used: selectedRAM, total: totalRAM }) }}</span>
        </div>

        <div class="lp-row">
          <label class="lp-row__txt" for="keep-open">
            {{ t('settings.game.keep_open') }}
            <small>{{
              keepOpen ? t('settings.game.keep_open_on') : t('settings.game.keep_open_off')
            }}</small>
          </label>
          <span class="lp-row__ctl">
            <SavedMark :on="flash === 'keepOpen'" />
            <input
              id="keep-open"
              v-model="keepOpen"
              type="checkbox"
              role="switch"
              class="ui-switch"
              @change="saveKeepOpen"
            />
          </span>
        </div>
      </section>

      <section id="set-display" class="ui-panel lp-card" data-open aria-labelledby="set-display-h">
        <h3 id="set-display-h" class="ui-h3">{{ t('settings.display.title') }}</h3>

        <div class="lp-row" role="group" aria-labelledby="set-lang-l">
          <span id="set-lang-l" class="lp-row__txt">
            {{ t('settings.display.language') }}
            <small>{{ t('settings.display.language_hint') }}</small>
          </span>
          <span class="lp-row__ctl">
            <SavedMark :on="flash === 'lang'" />
            <span class="lp-chips">
              <button
                v-for="lang in userStore.availableLangs"
                :key="lang"
                class="ui-chip"
                :data-lang="lang"
                :lang="lang"
                :aria-pressed="String(userStore.selectedLang === lang)"
                @click="chooseLang(lang)"
              >
                {{ t(`languages.${lang}`) }}
              </button>
            </span>
          </span>
        </div>

        <div class="lp-row" role="group" aria-labelledby="set-theme-l">
          <span id="set-theme-l" class="lp-row__txt">
            {{ t('settings.display.theme') }}
            <small>{{ themeHint }}</small>
          </span>
          <span class="lp-row__ctl">
            <SavedMark :on="flash === 'theme'" />
            <span class="lp-chips">
              <button
                v-for="option in THEMES"
                :key="option"
                class="ui-chip"
                :data-theme-choice="option"
                :aria-pressed="String(shell.themePref === option)"
                @click="chooseTheme(option)"
              >
                {{ t(`settings.display.themes.${option}`) }}
              </button>
            </span>
          </span>
        </div>

        <div class="lp-row" role="group" aria-labelledby="set-size-l">
          <span id="set-size-l" class="lp-row__txt">
            {{ t('settings.display.size') }}
            <small
              >{{ t('settings.display.size_hint') }}<br />
              <span v-for="keys in SIZE_KEYS" :key="keys[1]" class="lp-keys"
                ><kbd v-for="key in keys" :key="key" class="lp-key">{{ key }}</kbd></span
              >
            </small>
          </span>
          <span class="lp-row__ctl">
            <SavedMark :on="flash === 'size'" />
            <span class="lp-size">
              <button
                type="button"
                data-size="smaller"
                :aria-label="t('settings.display.size_smaller')"
                :disabled="shell.interfaceSize === INTERFACE_SIZES[0]"
                @click="resize(-1)"
              >
                <svg viewBox="0 0 16 16"><path d="M3 8h10" /></svg>
              </button>
              <output>{{ shell.interfaceSize }} %</output>
              <button
                type="button"
                data-size="larger"
                :aria-label="t('settings.display.size_larger')"
                :disabled="shell.interfaceSize === INTERFACE_SIZES.at(-1)"
                @click="resize(1)"
              >
                <svg viewBox="0 0 16 16"><path d="M3 8h10M8 3v10" /></svg>
              </button>
            </span>
          </span>
        </div>

        <div class="lp-row">
          <label class="lp-row__txt" for="animations">
            {{ t('settings.display.animations') }}
            <small>{{
              shell.animations
                ? t('settings.display.animations_on')
                : t('settings.display.animations_off')
            }}</small>
          </label>
          <span class="lp-row__ctl">
            <SavedMark :on="flash === 'animations'" />
            <input
              id="animations"
              type="checkbox"
              role="switch"
              class="ui-switch"
              :checked="shell.animations"
              @change="toggle('animations', () => shell.setAnimations($event.target.checked))"
            />
          </span>
        </div>
      </section>

      <section
        id="set-background"
        class="ui-panel lp-card lp-wide"
        data-open
        aria-labelledby="set-background-h"
      >
        <h3 id="set-background-h" class="ui-h3">{{ t('settings.background.title') }}</h3>

        <div class="lp-row">
          <label class="lp-row__txt" for="slideshow">
            {{ t('settings.background.slideshow') }}
            <small>{{ slideshowHint }}</small>
          </label>
          <span class="lp-row__ctl">
            <SavedMark :on="flash === 'slideshow'" />
            <input
              id="slideshow"
              type="checkbox"
              role="switch"
              class="ui-switch"
              :checked="shell.slideshow"
              :disabled="!shell.animations"
              @change="toggle('slideshow', () => shell.setSlideshow($event.target.checked))"
            />
          </span>
        </div>

        <div class="lp-bgs" role="radiogroup" :aria-label="t('settings.background.pick')">
          <button
            v-for="(scene, index) in SCENES"
            :key="scene.id"
            class="lp-bg"
            role="radio"
            :data-scene="scene.id"
            :aria-checked="String(shell.sceneIndex === index)"
            :class="{ 'is-on': shell.sceneIndex === index }"
            @click="pick(index)"
          >
            <img :src="sceneMedia(scene, shell.theme).image" alt="" />
            <i v-if="shell.sceneIndex === index" class="lp-bg__now">{{
              t('settings.background.current')
            }}</i>
            <i v-if="!scene.photo" class="lp-bg__kind">{{ t('settings.background.animated') }}</i>
            <span>{{ t(`scenes.${scene.id}`) }}</span>
          </button>
        </div>
        <p class="lp-foot">
          <SavedMark :on="flash === 'scene'" />{{ t('settings.background.hint') }}
        </p>
      </section>

      <section id="set-account" class="ui-panel lp-card" data-open aria-labelledby="set-account-h">
        <h3 id="set-account-h" class="ui-h3">{{ t('settings.account.title') }}</h3>
        <div class="ls-account">
          <span class="ls-account__head">
            <McPlayer :name="userStore.username || undefined" :px="5" />
          </span>
          <span class="ls-account__who">
            <b>{{ userStore.isAuth ? userStore.username : t('settings.account.signed_out') }}</b>
            <small>{{
              userStore.isAuth
                ? t('settings.account.microsoft')
                : t('settings.account.signed_out_hint')
            }}</small>
          </span>
        </div>
        <div class="lp-actions">
          <button
            v-if="userStore.isAuth"
            id="logout-btn"
            class="ui-btn ui-btn--ghost ui-btn--sm"
            @click="logout"
          >
            {{ t('settings.account.logout') }}
          </button>
          <button v-else class="ui-btn ui-btn--primary ui-btn--sm" @click="userStore.login()">
            {{ t('settings.account.login') }}
          </button>
        </div>
      </section>

      <section id="set-storage" class="ui-panel lp-card" data-open aria-labelledby="set-storage-h">
        <h3 id="set-storage-h" class="ui-h3">{{ t('settings.storage.title') }}</h3>
        <div class="lp-row">
          <span class="lp-row__txt">
            {{ t('settings.storage.game_dir') }}
            <small>{{ t('settings.storage.game_dir_hint') }}</small>
          </span>
          <button id="open-game-dir" class="ui-btn ui-btn--ghost ui-btn--sm" @click="openGameDir">
            {{ t('settings.storage.open') }}
          </button>
        </div>
        <div class="lp-row">
          <span class="lp-row__txt">
            {{ t('settings.storage.shaders_dir') }}
            <small>{{ t('settings.storage.shaders_dir_hint') }}</small>
          </span>
          <button class="ui-btn ui-btn--ghost ui-btn--sm" @click="openShaders">
            {{ t('settings.storage.open') }}
          </button>
        </div>
        <div class="lp-row">
          <span class="lp-row__txt">
            {{ t('settings.storage.logs_dir') }}
            <small>{{ t('settings.storage.logs_dir_hint') }}</small>
          </span>
          <button id="open-logs-dir" class="ui-btn ui-btn--ghost ui-btn--sm" @click="openLogs">
            {{ t('settings.storage.open') }}
          </button>
        </div>
        <div class="lp-row">
          <span class="lp-row__txt">
            {{ t('settings.storage.crash_dir') }}
            <small>{{ t('settings.storage.crash_dir_hint') }}</small>
          </span>
          <button id="open-crash-dir" class="ui-btn ui-btn--ghost ui-btn--sm" @click="openCrashes">
            {{ t('settings.storage.open') }}
          </button>
        </div>
        <div class="lp-row lp-row--repair" :data-repair="repair">
          <span class="lp-row__txt">
            {{ t('settings.storage.repair') }}
            <small>{{
              repair === 'confirm'
                ? t('settings.storage.repair_confirm')
                : shell.gameRunning
                  ? t('settings.storage.repair_blocked')
                  : t('settings.storage.repair_hint')
            }}</small>
          </span>
          <span v-if="repair === 'confirm'" class="lp-row__actions">
            <button class="ui-btn ui-btn--ghost ui-btn--sm" @click="repair = 'idle'">
              {{ t('settings.storage.cancel') }}
            </button>
            <button
              id="repair-confirm"
              class="ui-btn ui-btn--primary ui-btn--sm"
              @click="runRepair"
            >
              {{ t('settings.storage.repair_confirm_action') }}
            </button>
          </span>
          <button
            v-else
            id="repair-install"
            class="ui-btn ui-btn--ghost ui-btn--sm"
            :disabled="repair === 'running' || shell.gameRunning"
            @click="repair = 'confirm'"
          >
            {{
              repair === 'running'
                ? t('settings.storage.repairing', { percent: repairPercent })
                : t('settings.storage.repair_action')
            }}
          </button>
        </div>
        <p class="lp-foot">{{ t('settings.storage.crash_hint') }}</p>
      </section>

      <section
        v-if="beta"
        id="set-beta"
        class="ui-panel lp-card lp-wide"
        data-open
        aria-labelledby="set-beta-h"
      >
        <h3 id="set-beta-h" class="ui-h3">{{ t('settings.environment.title') }}</h3>
        <div class="lp-row">
          <label class="lp-row__txt" for="env-select">
            {{ t('settings.environment.label') }}
            <small>{{ t('settings.environment.hint') }}</small>
          </label>
          <select
            id="env-select"
            v-model="selectedEnvironment"
            class="lp-select"
            @change="onEnvironmentChange"
          >
            <option
              v-for="env in ENVIRONMENTS"
              :key="env.id"
              :value="env.id"
              :disabled="!env.enabled"
            >
              {{ t(`settings.environment.${env.id}`) }}
            </option>
          </select>
        </div>
      </section>

      <section
        id="set-about"
        class="ui-panel ui-panel--lines lp-card lp-wide"
        data-open
        aria-labelledby="set-about-h"
      >
        <h3 id="set-about-h" class="ui-h3">{{ t('settings.about.title') }}</h3>
        <div class="ls-about">
          <img class="ls-about__logo" :src="logo" alt="" />
          <div class="ls-about__txt">
            <b id="launcherVersion" data-copy>{{
              t('settings.about.version', { version: launcherVersion })
            }}</b>
            <small>{{ t('settings.about.tagline') }}</small>
          </div>
          <span class="lp-actions">
            <button class="ui-btn ui-btn--ghost ui-btn--sm" @click="openWebsite">
              {{ t('settings.about.website') }}
            </button>
            <button class="ui-btn ui-btn--ghost ui-btn--sm" @click="openDiscord">
              {{ t('settings.about.discord') }}
            </button>
          </span>
        </div>
        <p id="minecraftDisclaimer" class="lp-foot">{{ t('settings.about.disclaimer') }}</p>
      </section>
    </div>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import McPlayer from '../components/McPlayer.vue'
import SavedMark from '../components/SavedMark.vue'
import { useUserStore } from '../stores/userStore'
import { THEMES, useShellStore } from '../stores/shellStore'
import { SCENES, sceneMedia } from '../js/scenes'
import { ENVIRONMENTS, buildVersion, isBeta } from '../../../shared/channel'
import { COMFORTABLE_RAM_GB, DEFAULT_RAM_GB, fromFlag, toFlag } from '../../../shared/defaults'
import { INTERFACE_SIZES, nextInterfaceSize } from '../../../shared/interfaceSize'
import { currentEnvironment } from '../js/environment'
import logo from '@res/img/Crafting_Table.png'

const FLASH_MS = 1800
const SIZE_KEYS = [
  ['Ctrl', '+'],
  ['Ctrl', '−'],
  ['Ctrl', '0']
]

const { t, locale } = useI18n()
const userStore = useUserStore()
const shell = useShellStore()

const launcherVersion = buildVersion()
const beta = isBeta()
const selectedEnvironment = ref(currentEnvironment().id)

const totalRAM = ref(0)
const maxRAM = ref(0)
const selectedRAM = ref(DEFAULT_RAM_GB)
const keepOpen = ref(true)
const flash = ref(null)
let flashTimer = null

const ramOptions = computed(() => Array.from({ length: maxRAM.value }, (_, i) => i + 1))
const recommendedRAM = computed(() => Math.min(DEFAULT_RAM_GB, maxRAM.value || DEFAULT_RAM_GB))
const ramShare = computed(() =>
  totalRAM.value ? Math.min(100, Math.round((selectedRAM.value / totalRAM.value) * 100)) : 0
)
const ramHint = computed(() =>
  maxRAM.value && maxRAM.value < COMFORTABLE_RAM_GB
    ? t('settings.game.ram_hint_low', { total: totalRAM.value })
    : totalRAM.value
      ? t('settings.game.ram_hint_pc', { total: totalRAM.value, amount: recommendedRAM.value })
      : t('settings.game.ram_hint', { amount: recommendedRAM.value })
)
const themeHint = computed(() =>
  shell.themePref === 'system'
    ? t('settings.display.theme_system_hint', {
        current: t(`settings.display.themes.${shell.theme}`).toLowerCase()
      })
    : t('settings.display.theme_hint')
)
const slideshowHint = computed(() =>
  !shell.animations
    ? t('settings.background.slideshow_still')
    : shell.slideshow
      ? t('settings.background.slideshow_on')
      : t('settings.background.slideshow_off')
)

const groups = computed(() => [
  { id: 'set-game', label: t('settings.game.title') },
  { id: 'set-display', label: t('settings.display.title') },
  { id: 'set-background', label: t('settings.background.title') },
  { id: 'set-account', label: t('settings.account.title') },
  { id: 'set-storage', label: t('settings.storage.title') },
  ...(beta ? [{ id: 'set-beta', label: t('settings.environment.title') }] : []),
  { id: 'set-about', label: t('settings.about.title') }
])
const activeGroup = ref('set-game')
let scroller = null

function showSaved(key) {
  flash.value = key
  clearTimeout(flashTimer)
  flashTimer = setTimeout(() => (flash.value = null), FLASH_MS)
}

async function saved(key, action) {
  try {
    await action()
    showSaved(key)
  } catch (error) {
    window.api.logger('error', `Failed to save the ${key} setting: ${error}`)
  }
}

const toggle = (key, action) => saved(key, action)
const saveRam = () => saved('ram', () => window.api.saverSave('allocatedRam', selectedRAM.value))
const saveKeepOpen = () =>
  saved('keepOpen', () => window.api.saverSave('keepLauncherOpen', toFlag(keepOpen.value)))
const chooseTheme = (value) => saved('theme', () => shell.setTheme(value))
const resize = (direction) =>
  saved('size', () => shell.setInterfaceSize(nextInterfaceSize(shell.interfaceSize, direction)))
const pick = (index) => saved('scene', () => shell.pickScene(index))

function chooseLang(lang) {
  if (userStore.selectedLang === lang) return
  userStore.setLang(locale, lang)
  showSaved('lang')
}

function jump(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

async function loadRam() {
  const [saved, total, max] = await Promise.all([
    window.api.saverLoad('allocatedRam'),
    window.api.getTotalRAM(),
    window.api.getMaxAllocatableRAM()
  ])
  totalRAM.value = total
  maxRAM.value = max
  // Same rule as the main process: saved value (or default), capped by what the system allows.
  const wanted = Number(saved)
  selectedRAM.value = Math.min(
    Number.isInteger(wanted) && wanted >= 1 ? wanted : DEFAULT_RAM_GB,
    max
  )
}

async function loadKeepOpen() {
  keepOpen.value = fromFlag(await window.api.saverLoad('keepLauncherOpen'), true)
}

async function onEnvironmentChange() {
  try {
    await window.api.setEnvironment(selectedEnvironment.value)
  } catch {
    selectedEnvironment.value = currentEnvironment().id
  }
}

const openGameDir = () => window.api.openLocalGameFile()
const openLogs = () => window.api.openLogsFolder()
const openCrashes = () => window.api.openCrashReportsFolder()

const repair = ref('idle')
const repairPercent = ref(0)
let stopRepairProgress = null

async function runRepair() {
  repair.value = 'running'
  repairPercent.value = 0
  stopRepairProgress = window.api.onGlobalProgress((data) => {
    repairPercent.value = Math.floor((data?.value ?? 0) * 100)
  })
  try {
    await window.api.repairInstallation()
  } catch (error) {
    window.api.logger('error', `Repair failed: ${error}`)
  } finally {
    stopRepairProgress?.()
    stopRepairProgress = null
    repair.value = 'idle'
  }
}
const openShaders = () => window.api.openShaderpacksFolder()
const openDiscord = () => window.api.openDiscord()

function openWebsite() {
  window.api.openWebsite(currentEnvironment().website)
}

function logout() {
  window.api.logoutMS()
  userStore.logout()
}

function followScroll() {
  const top = scroller.getBoundingClientRect().top + 120
  const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4
  const ids = groups.value.map((g) => g.id)
  if (atBottom) return (activeGroup.value = ids[ids.length - 1])
  activeGroup.value =
    ids.filter((id) => document.getElementById(id)?.getBoundingClientRect().top <= top).pop() ??
    ids[0]
}

onMounted(async () => {
  scroller = document.querySelector('.lf-scroll')
  scroller?.addEventListener('scroll', followScroll, { passive: true })
  try {
    await Promise.all([loadRam(), loadKeepOpen()])
  } catch (error) {
    window.api.logger('error', `Failed to read the settings: ${error}`)
  }
})

onBeforeUnmount(() => {
  clearTimeout(flashTimer)
  stopRepairProgress?.()
  scroller?.removeEventListener('scroll', followScroll)
})
</script>
