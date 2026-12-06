<template>
  <router-view></router-view>
</template>

<script setup>
import { onMounted } from 'vue'
import { usePodiumStore } from './stores/podiumStore'
import router from './router'
import { useUserStore } from './stores/userStore'

import { useI18n } from 'vue-i18n'
const userStore = useUserStore()

const podiumStore = usePodiumStore()

const { locale } = useI18n()

onMounted(async () => {
  podiumStore.fetchData()
  userStore.initLang(locale)
  router.push('/')
})
</script>
