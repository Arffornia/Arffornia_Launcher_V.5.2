<template>
  <div class="notification-content">
    <div ref="notificationsContainer" class="notification-container">
      <Notification
        v-for="notif in notifications"
        :id="notif.id"
        :key="notif.id"
        :message-key="notif.messageKey"
        :params="notif.params"
        :type="notif.type"
        :action="notif.action"
        @close="removeNotification(notif.id)"
      />
    </div>
  </div>
</template>

<script setup>
import { useNotificationStore } from '../stores/notificationStore'
import Notification from '../components/Notification.vue'

const notificationStore = useNotificationStore()
const notifications = notificationStore.notifications

function removeNotification(id) {
  notificationStore.removeNotification(id)
}
</script>

<style scoped>
.notification-container {
  position: absolute;
  top: 15%;
  right: 0%;
  z-index: 99;
  padding-right: 2%;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
</style>
