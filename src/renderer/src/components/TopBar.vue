<template>
  <div class="info-bar">
    <img
      class="info-btn"
      src="@res/img/icon/internet/internet.png"
      :alt="t('nav.website')"
      :title="t('nav.website')"
      @click="openWebsite"
    />
    <img
      class="info-btn"
      src="@res/img/icon/discord/discord.png"
      :alt="t('nav.discord')"
      :title="t('nav.discord')"
      @click="openDiscord"
    />
    <ServerStatue />
  </div>
</template>

<script setup>
import ServerStatue from '../components/ServerStatue.vue'
import { currentEnvironment } from '../js/environment'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

function openDiscord() {
  window.api.openDiscord()
}

function openWebsite() {
  window.api.openWebsite(currentEnvironment().website)
}
</script>

<style scoped>
.info-bar {
  transform: scale(0.73);
  transform-origin: top right;

  position: absolute;
  top: 3%;
  right: 3%;
  border: solid 3px var(--arf-accent);
  background-color: var(--arf-bg);
  border-radius: 15px;
  display: flex;
  gap: 20px;
  align-items: center;

  padding: 0 20px;
  z-index: 500;
}

.info-btn {
  width: 30px;
  height: 30%;
}

.info-btn:hover {
  cursor: pointer;
}
</style>
