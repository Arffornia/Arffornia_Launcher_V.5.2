<template>
  <teleport to="body">
    <transition name="fade">
      <div v-if="crash" class="modal-backdrop">
        <div
          class="modal-window"
          role="dialog"
          aria-modal="true"
          aria-labelledby="crash-report-title"
        >
          <div class="modal-header">
            <img src="@res/img/icon/fire/fires.png" class="crash-icon" alt="" />
            <div>
              <h2 id="crash-report-title" class="crash-title">{{ t('crash_report.title') }}</h2>
              <p v-if="crash.exitCode !== null" class="crash-exit">
                {{ t('crash_report.exit_code', { code: crash.exitCode }) }}
              </p>
            </div>
          </div>

          <p class="crash-question">{{ t('crash_report.question') }}</p>
          <p class="crash-details">
            {{
              crash.hasCrashReport ? t('crash_report.details') : t('crash_report.details_no_file')
            }}
          </p>

          <label class="crash-label" for="crash-report-comment">
            {{ t('crash_report.comment_label') }}
          </label>
          <textarea
            id="crash-report-comment"
            v-model="comment"
            class="crash-comment"
            maxlength="2000"
            rows="3"
            :placeholder="t('crash_report.comment_placeholder')"
            :disabled="sending"
          ></textarea>

          <div class="modal-footer">
            <button class="btn btn-secondary" :disabled="sending" @click="ignore">
              {{ t('crash_report.ignore') }}
            </button>
            <button class="btn btn-primary" :disabled="sending" @click="send">
              {{ sending ? t('crash_report.sending') : t('crash_report.send') }}
            </button>
          </div>
        </div>
      </div>
    </transition>
  </teleport>
</template>

<script setup>
import { onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const crash = ref(null)
const comment = ref('')
const sending = ref(false)
let unsubscribe = null

onMounted(() => {
  unsubscribe = window.api.onCrashDetected((info) => {
    crash.value = {
      exitCode: typeof info?.exitCode === 'number' ? info.exitCode : null,
      hasCrashReport: Boolean(info?.hasCrashReport)
    }
    comment.value = ''
    sending.value = false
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

<style scoped>
.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(9, 7, 10, 0.85);
  backdrop-filter: blur(8px);
  z-index: 1000;
  display: flex;
  justify-content: center;
  align-items: center;
}

.modal-window {
  background: #1a1224;
  border: 2px solid #ff7300;
  border-radius: 20px;
  width: 90%;
  max-width: 560px;
  padding: 28px;
  box-sizing: border-box;
  color: #fff;
  font-family: Montserrat, sans-serif;
  box-shadow:
    0 20px 50px rgba(0, 0, 0, 0.8),
    0 0 30px rgba(255, 115, 0, 0.2);
}

.modal-header {
  display: flex;
  gap: 16px;
  align-items: center;
  margin-bottom: 18px;
}

.crash-icon {
  width: 56px;
  height: 56px;
  border-radius: 12px;
  border: 2px solid #ff7300;
  background: #261d31;
  padding: 6px;
  box-sizing: border-box;
}

.crash-title {
  margin: 0;
  font-size: 22px;
  font-weight: 800;
}

.crash-exit {
  margin: 4px 0 0;
  font-size: 13px;
  color: #b3a7c2;
}

.crash-question {
  margin: 0 0 8px;
  font-size: 16px;
  font-weight: 700;
}

.crash-details {
  margin: 0 0 18px;
  font-size: 13px;
  line-height: 1.5;
  color: #d1c4e9;
}

.crash-label {
  display: block;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #ff7300;
}

.crash-comment {
  width: 100%;
  box-sizing: border-box;
  resize: vertical;
  min-height: 72px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid #3d2f4e;
  background: #120b18;
  color: #fff;
  font: inherit;
  font-size: 14px;
}

.crash-comment:focus {
  outline: none;
  border-color: #ff7300;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 22px;
}

.btn {
  padding: 12px 22px;
  border-radius: 10px;
  border: none;
  font-weight: 700;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.2s;
}

.btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.btn-primary {
  background: #ff7300;
  color: #fff;
}

.btn-primary:hover:not(:disabled) {
  background: #e06500;
}

.btn-secondary {
  background: #3d2f4e;
  color: #fff;
}

.btn-secondary:hover:not(:disabled) {
  background: #4b3a60;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
