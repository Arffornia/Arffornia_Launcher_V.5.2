<template>
  <div class="settings-content">
    <p id="page-title" class="panel-surface">{{ t('settings.title') }}</p>
    <div class="section-container">
      <div class="section-box">
        <p class="title">{{ t('settings.game.title') }}</p>
        <div class="info">
          <div class="info-list">
            <div class="content">
              {{ t('settings.game.ram') }}
              <div class="container">
                <div class="select">
                  <select
                    v-if="ramOptions.length"
                    id="ram-select"
                    v-model="selectedRAM"
                    @change="onRamChangeEvent"
                  >
                    <option v-for="ram in ramOptions" :key="ram" :value="ram">
                      {{ t('settings.game.ram_value', { amount: ram }) }}
                    </option>
                  </select>
                </div>
              </div>
            </div>

            <div class="content">
              {{ t('settings.game.language') }}
              <div class="select">
                <select
                  id="lang-select"
                  v-model="userStore.selectedLang"
                  @change="onLangChangeEvent"
                >
                  <option v-for="lang in userStore.availableLangs" :key="lang" :value="lang">
                    {{ t(`languages.${lang}`) }}
                  </option>
                </select>
              </div>
            </div>

            <div class="content">
              {{ t('settings.game.logout') }}
              <input
                class="mediumBtn"
                type="button"
                :value="t('settings.game.logout_btn')"
                @click="logoutMSEvent"
              />
            </div>
          </div>
        </div>
      </div>

      <div class="section-box">
        <p class="title">{{ t('settings.launcher.title') }}</p>
        <div class="info">
          <div class="info-list">
            <div class="content">
              {{ t('settings.launcher.theme.label') }}
              <div class="select">
                <select
                  id="theme-select"
                  :value="shell.themePref"
                  @change="shell.setTheme($event.target.value)"
                >
                  <option v-for="option in themeOptions" :key="option.value" :value="option.value">
                    {{ option.label }}
                  </option>
                </select>
              </div>
            </div>

            <div class="content">
              {{ t('settings.launcher.game_file') }}
              <input
                class="mediumBtn"
                type="button"
                :value="t('settings.launcher.game_file_btn')"
                @click="openLocalGameFileEvent"
              />
            </div>

            <div class="content">
              {{ t('settings.launcher.launcher_version') }}
              <p v-if="beta" id="launcherVersion">
                {{ t('settings.launcher.version_value_beta', { version: launcherVersion }) }}
              </p>
              <p v-else id="launcherVersion">
                {{ t('settings.launcher.version_value', { version: launcherVersion }) }}
              </p>
            </div>
          </div>
          <p id="minecraftDisclaimer">{{ t('settings.launcher.disclaimer') }}</p>
        </div>
      </div>

      <!-- Beta builds only (spec 016): which server, website API and mod list the game uses. -->
      <div v-if="beta" class="section-box">
        <p class="title">{{ t('settings.environment.title') }}</p>
        <div class="info">
          <div class="info-list">
            <div class="content">
              {{ t('settings.environment.label') }}
              <div class="select">
                <select
                  id="env-select"
                  v-model="selectedEnvironment"
                  @change="onEnvironmentChangeEvent"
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
            </div>
          </div>
          <p id="environmentHint">{{ t('settings.environment.hint') }}</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, onMounted } from 'vue'
import { useUserStore } from '../stores/userStore'
import { useShellStore } from '../stores/shellStore'

import { useI18n } from 'vue-i18n'
import { ENVIRONMENTS, buildVersion, isBeta } from '../../../shared/channel'
import { currentEnvironment } from '../js/environment'

const { t, locale } = useI18n()

const launcherVersion = buildVersion()
const beta = isBeta()
const selectedEnvironment = ref(currentEnvironment().id)

const totalRAM = ref(0)
const ramOptions = ref([])
const selectedRAM = ref(5)

const userStore = useUserStore()
const shell = useShellStore()
const themeOptions = computed(() => [
  { value: 'dark', label: t('settings.launcher.theme.dark') },
  { value: 'light', label: t('settings.launcher.theme.light') },
  { value: 'system', label: t('settings.launcher.theme.system') }
])

onMounted(async () => {
  await initRam()
})

async function initRam() {
  const savedSelectedRam = Number(await window.api.saverLoad('allocatedRam'))

  totalRAM.value = await window.api.getTotalRAM()
  const maxRAM = await window.api.getMaxAllocatableRAM()
  ramOptions.value = Array.from({ length: maxRAM }, (_, i) => i + 1)

  // Same rule as the main process: saved value (or default), capped by what the system allows.
  const wanted =
    Number.isInteger(savedSelectedRam) && savedSelectedRam >= 1
      ? savedSelectedRam
      : selectedRAM.value
  selectedRAM.value = Math.min(wanted, maxRAM)
}

const onLangChangeEvent = () => {
  userStore.setLang(locale, userStore.selectedLang)
}

async function onEnvironmentChangeEvent() {
  try {
    await window.api.setEnvironment(selectedEnvironment.value)
  } catch {
    selectedEnvironment.value = currentEnvironment().id
  }
}

const onRamChangeEvent = () => {
  window.api.saverSave('allocatedRam', selectedRAM.value)
}

function openLocalGameFileEvent() {
  window.api.openLocalGameFile()
}

function logoutMSEvent() {
  window.api.logoutMS()
  userStore.logout()
}
</script>

<style scoped>
select {
  /* Reset Select */
  appearance: none;
  outline: 10px red;
  border: 0;
  box-shadow: none;
  /* Personalize */
  flex: 1;
  padding: 0 1em;
  color: #fff;
  font-weight: 700;
  font-size: 100%;
  background-color: #2c3e50;
  background-image: none;
  cursor: pointer;
}

/* Custom Select wrapper */
.select {
  position: relative;
  display: flex;
  width: 10em;
  height: 3em;
  border-radius: 7px;
  overflow: hidden;
  border: 2px solid transparent;
}

.select:hover {
  transition: 0.25s all ease;
  border: 2px solid var(--arf-color-state-warning);
}

/* Arrow */
.select::after {
  content: '\25BC';
  position: absolute;
  top: 0;
  right: 0;
  padding: 1em;
  background-color: #34495e;
  transition: 0.25s all ease;
  pointer-events: none;
}

/* Transition */
.select:hover::after {
  color: var(--arf-color-state-warning);
}

#page-title {
  font-size: 250%;
  font-weight: 800;
  display: inline-block;
  padding: 0 25px;
  margin: 50px 0px 10px 0px;
}

#minecraftDisclaimer {
  margin-top: 12px;
  font-size: 0.75em;
  opacity: 0.7;
}

#environmentHint {
  opacity: 0.7;
  font-size: 0.85em;
}

#launcherVersion {
  font-weight: 700;
  font-size: 125%;
  color: var(--arf-accent);
}

.info-list {
  padding-left: 30px;
  display: flex;
  flex-direction: column;
  gap: 25px;
}

.info-list .content {
  display: flex;
  align-items: center;
  gap: 10px;
}

.info-list .content::before {
  content: '⮚';
}

.section-container {
  display: flex;
  flex-direction: column;
  gap: 25px;
}

.settings-content {
  padding: 0em 2em;
  color: #fff;
}

.section-box {
  padding: 20px 25px;
  border: solid 3px var(--arf-accent);
  border-radius: 10px;
  background-color: #160020d1;
}

.section-box .title {
  font-weight: 700;
  font-size: 175%;
  margin: 0px 0px 35px 0px;
}

.mediumBtn {
  height: 50px;
  font-weight: 1000;
  min-width: 200px;
  font-size: 125%;
  border-radius: 5px;
  padding: 2px 10px;
  transition: 0.3s all ease;
  background-color: var(--arf-accent);
  display: block;
  outline: none;
  border: none;
  width: fit-content;
  color: white;
}

.mediumBtn:hover {
  font-size: 140%;
  box-shadow: 0px 15px 20px color-mix(in srgb, var(--arf-accent) 59.2%, transparent);
  transform: translateY(-3px);
}
</style>
