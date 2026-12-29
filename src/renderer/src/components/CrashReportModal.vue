<template>
  <teleport to="body">
    <transition name="lc-fade">
      <div v-if="crash" class="lc-backdrop">
        <div
          ref="dialog"
          class="ui-panel ui-panel--lines lc-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="crash-report-title"
          aria-describedby="crash-report-question"
          @keydown.esc.prevent="ignore"
        >
          <div class="lc-head">
            <span class="lc-icon"><img src="@res/img/icon/fire/fires.png" alt="" /></span>
            <div>
              <div class="ui-eyebrow">{{ t('crash_report.eyebrow') }}</div>
              <h2 id="crash-report-title" class="ui-h3 lc-title">{{ t('crash_report.title') }}</h2>
              <p v-if="crash.exitCode !== null" class="crash-exit" data-copy>
                {{ t('crash_report.exit_code', { code: crash.exitCode }) }}
              </p>
            </div>
          </div>

          <p id="crash-report-question" class="crash-question">{{ t('crash_report.question') }}</p>
          <p class="crash-details crash-advice">{{ t('crash_report.advice') }}</p>
          <p class="crash-details">
            {{
              crash.hasCrashReport ? t('crash_report.details') : t('crash_report.details_no_file')
            }}
          </p>

          <div class="ui-field">
            <label for="crash-report-comment">{{ t('crash_report.comment_label') }}</label>
            <textarea
              id="crash-report-comment"
              v-model="comment"
              class="ui-input crash-comment"
              maxlength="2000"
              rows="3"
              :placeholder="t('crash_report.comment_placeholder')"
              :disabled="sending"
            ></textarea>
          </div>

          <div class="lc-foot">
            <button class="ui-btn ui-btn--ghost ui-btn--sm" :disabled="sending" @click="ignore">
              {{ t('crash_report.ignore') }}
            </button>
            <button class="ui-btn ui-btn--primary ui-btn--sm" :disabled="sending" @click="send">
              {{ sending ? t('crash_report.sending') : t('crash_report.send') }}
            </button>
          </div>
        </div>
      </div>
    </transition>
  </teleport>
</template>

<script setup>
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const crash = ref(null)
const comment = ref('')
const sending = ref(false)
const dialog = ref(null)
let unsubscribe = null

onMounted(() => {
  unsubscribe = window.api.onCrashDetected((info) => {
    crash.value = {
      exitCode: typeof info?.exitCode === 'number' ? info.exitCode : null,
      hasCrashReport: Boolean(info?.hasCrashReport)
    }
    comment.value = ''
    sending.value = false
    nextTick(() => dialog.value?.querySelector('textarea')?.focus())
  })
})

onUnmounted(() => unsubscribe?.())

async function send() {
  sending.value = true
  try {
    // The main process shows the success or failure notification.
    await window.api.sendCrashReport(comment.value)
  } finally {
    sending.value = false
    crash.value = null
  }
}

function ignore() {
  window.api.dismissCrashReport()
  crash.value = null
}
</script>
