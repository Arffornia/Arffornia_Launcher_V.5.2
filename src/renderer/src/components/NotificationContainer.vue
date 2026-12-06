<template>
  <div class="arf-toasts lt-toasts" :aria-label="t('nav.notifications')">
    <TransitionGroup tag="div" class="arf-toasts__list notification-container" name="lt-toast">
      <Notification
        v-for="notif in toasts"
        :id="notif.id"
        :key="notif.id"
        :message-key="notif.messageKey"
        :params="notif.params"
        :type="notif.type"
        :action="notif.action"
        :time="notif.time"
        :countdown="notif.type !== 'error'"
        @close="notificationStore.removeNotification(notif.id)"
      />
    </TransitionGroup>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useNotificationStore } from '../stores/notificationStore'
import Notification from './Notification.vue'

const { t } = useI18n()
const notificationStore = useNotificationStore()
const toasts = computed(() => notificationStore.toasts.slice().reverse())
</script>
