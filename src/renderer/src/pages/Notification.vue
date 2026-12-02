<template>
  <div class="notification-page">
    <div class="notification-panel panel-surface">
      <h2>{{ t('notifications_page.title') }}</h2>
      <p>{{ t('notifications_page.empty') }}</p>
    </div>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>

<style scoped>
.notification-page {
  padding: 150px 2em 0;
}

.notification-panel {
  padding: 20px 25px;
}

.notification-panel h2 {
  margin: 0 0 15px;
  font-size: 175%;
  font-weight: 700;
}

.notification-panel p {
  margin: 0;
  color: #ffffffbd;
}
</style>
