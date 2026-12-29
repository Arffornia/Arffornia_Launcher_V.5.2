<template>
  <div class="arf-toast" :class="[`arf-toast--${tone}`, { 'is-flat': flat }]" role="status">
    <div class="arf-toast__card notification-content">
      <span class="arf-toast__icon" aria-hidden="true">
        <svg v-if="type === 'error'" viewBox="0 0 16 16"><path d="M8 3.5v5.5M8 11.6v.9" /></svg>
        <svg v-else-if="type === 'update'" viewBox="0 0 16 16">
          <path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10" />
        </svg>
        <svg v-else viewBox="0 0 16 16"><path d="M8 7v5.5M8 3.6v.9" /></svg>
      </span>
      <div class="arf-toast__text">
        <p class="arf-toast__eyebrow">
          {{ t(`notification.type.${typeKey}`) }}<span class="lt-time">{{ timeLabel }}</span>
        </p>
        <p class="arf-toast__message title" data-copy>{{ t(props.messageKey, messageParams) }}</p>
        <button
          v-if="props.action"
          class="ui-btn ui-btn--primary ui-btn--sm action-btn"
          @click="retry"
        >
          {{ t('notification.retry') }}
        </button>
      </div>
      <button
        class="arf-toast__close"
        :data-tip="t('common.close')"
        :aria-label="t('common.close')"
        @click="emit('close', props.id)"
      >
        <svg viewBox="0 0 10 10">
          <path d="M1 0 5 4l4-4 1 1-4 4 4 4-1 1-4-4-4 4-1-1 4-4-4-4z" />
        </svg>
      </button>
      <i
        v-if="countdown"
        class="arf-toast__bar"
        :style="{ '--arf-toast-duration': `${TOAST_MS}ms` }"
      ></i>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { hostLabelKey } from '../../../shared/hostLabels'
import { TOAST_MS } from '../stores/notificationStore'

const { t, locale } = useI18n()

const props = defineProps({
  messageKey: { type: String, required: true },
  params: { type: Object, default: () => ({}) },
  type: { type: String, required: true },
  id: { type: [String, Number], required: true },
  action: { type: String, default: null },
  time: { type: Number, default: () => Date.now() },
  countdown: { type: Boolean, default: false },
  flat: { type: Boolean, default: false }
})

const emit = defineEmits(['close'])

const TONES = { error: 'error', update: 'reward', msg: 'info' }
const tone = computed(() => TONES[props.type] || 'info')
const typeKey = computed(() => (TONES[props.type] ? props.type : 'msg'))

const timeLabel = computed(() =>
  new Intl.DateTimeFormat(locale.value, { hour: '2-digit', minute: '2-digit' }).format(props.time)
)

const messageParams = computed(() =>
  props.params.host === undefined
    ? props.params
    : { ...props.params, host: t(hostLabelKey(props.params.host)) }
)

function retry() {
  emit('close', props.id)
  if (props.action === 'retry_install') window.api.installGame()
  else window.api.launchMC()
}
</script>
