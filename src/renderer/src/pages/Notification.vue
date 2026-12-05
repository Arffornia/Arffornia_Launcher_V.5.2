<template>
  <div class="ui-wrap lp ln">
    <div class="ui-sec-h" data-open>
      <div>
        <div class="ui-eyebrow">{{ t('notifications_page.eyebrow') }}</div>
        <h2 class="ui-h2">{{ t('notifications_page.title') }}</h2>
      </div>
      <button
        v-if="items.length"
        class="ui-btn ui-btn--ghost ui-btn--sm"
        @click="notificationStore.clear()"
      >
        {{ t('notifications_page.clear') }}
      </button>
    </div>

    <TransitionGroup v-if="items.length" tag="div" class="ln-list" name="lt-toast">
      <Notification
        v-for="notif in items"
        :id="notif.id"
        :key="notif.id"
        flat
        :message-key="notif.messageKey"
        :params="notif.params"
        :type="notif.type"
        :action="notif.action"
        :time="notif.time"
        @close="notificationStore.removeNotification(notif.id)"
      />
    </TransitionGroup>

    <div v-else class="ui-empty ln-empty" data-open>
      <span class="ui-hex"><img :src="lanternIcon" alt="" /></span>
      <p>{{ t('notifications_page.empty') }}</p>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Notification from '../components/Notification.vue'
import { useNotificationStore } from '../stores/notificationStore'
import lanternIcon from '@res/img/icon/lantern/lantern_lit.png'

const { t } = useI18n()
const notificationStore = useNotificationStore()
const items = computed(() => notificationStore.notifications.slice().reverse())
</script>
