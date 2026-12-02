<template>
  <div class="notification-content" @click="clickEvent">
    <a class="close-btn" :title="t('common.close')" @click.stop="closeEvent">×</a>
    <img class="image" :src="imageSrc" :alt="t('notification.icon_alt')" />
    <div class="body">
      <p class="title">{{ t(props.messageKey, messageParams) }}</p>
      <button v-if="props.action === 'retry_launch'" class="action-btn" @click.stop="retryLaunch">
        {{ t('notification.retry') }}
      </button>
    </div>
    <p class="time">{{ notifTime }}</p>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { hostLabelKey } from '../../../shared/hostLabels'

const { t } = useI18n()

const notifTime = ref(getCurrentTime())

const props = defineProps({
  messageKey: {
    type: String,
    required: true
  },
  params: {
    type: Object,
    default: () => ({})
  },
  type: {
    type: String,
    required: true
  },
  id: {
    type: [String, Number],
    required: true
  },
  action: {
    type: String,
    default: null
  }
})

const imageMap = {
  msg: new URL('../../../../resources/img/icon/mail/email_icon.png', import.meta.url).href,
  update: new URL('../../../../resources/img/icon/update/update_white.png', import.meta.url).href,
  error: new URL('../../../../resources/img/icon/error/circle.png', import.meta.url).href
}

const messageParams = computed(() =>
  props.params.host === undefined
    ? props.params
    : { ...props.params, host: t(hostLabelKey(props.params.host)) }
)

const imageSrc = computed(() => {
  return imageMap[props.type] || imageMap['msg']
})

const emit = defineEmits(['close'])

function clickEvent() {
  window.api.logger('info', `Click on the notif !`)
}

function retryLaunch() {
  emit('close', props.id)
  window.api.launchMC()
}

function closeEvent() {
  window.api.logger('info', `Close the notif !`)
  emit('close', props.id)
}

function getCurrentTime() {
  const now = new Date()
  const hours = String(now.getHours()).padStart(2, '0')
  const minutes = String(now.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}
</script>

<style scoped>
.notification-content {
  width: 300px;
  min-height: 90px;
  background-color: var(--arf-surface);
  border: 2px solid var(--arf-accent);
  border-radius: 2em 20px 2.5em 0.2in;
  display: flex;
  position: relative;
  animation: slideIn 1s ease;
}

.image {
  margin-top: auto;
  margin-bottom: auto;
  height: 40px;
  max-width: 80px;
  margin-left: 15px;
}

.body {
  margin-top: auto;
  margin-bottom: auto;
  padding: 10px 0 22px;
}

.title {
  margin: 0;
  color: #fff;
  padding: 0 22px 0 15px;
  font-size: 100%;
  line-height: 130%;
  white-space: pre-line;
}

.action-btn {
  margin: 6px 0 0 15px;
  padding: 3px 12px;
  color: #fff;
  font-weight: 700;
  background-color: var(--arf-accent);
  border: none;
  border-radius: 8px;
  cursor: pointer;
}

.close-btn {
  width: 20px;
  height: 20px;
  position: absolute;
  top: 0;
  right: 0;
  color: #fff;
  font-weight: 700;
  border: 2px solid var(--arf-accent);
  border-radius: 50%;
  text-align: center;
  cursor: pointer;
  background-color: var(--arf-surface);
}

@keyframes slideIn {
  from {
    transform: translateX(100%);
  }
  to {
    transform: translateX(0);
  }
}

.time {
  margin: 0;
  position: absolute;
  bottom: 0%;
  right: 0%;

  padding-bottom: 7px;
  padding-right: 15px;

  color: #c2c2c2d3;
}
</style>
