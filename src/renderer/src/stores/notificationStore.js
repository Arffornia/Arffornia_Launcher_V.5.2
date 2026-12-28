import { defineStore } from 'pinia'

let nextId = 0
const KNOWN_ACTIONS = new Set(['retry_launch'])
const SIGN_IN_FAILURE = /^notifications\.(login|network)_/
/** Errors and sticky ones stay on screen until closed; the rest slide away after this and wait on the Notifications page. */
export const TOAST_MS = 7000

export const useNotificationStore = defineStore('notification', {
  state: () => ({
    notifications: []
  }),
  getters: {
    toasts: (state) => state.notifications.filter((n) => n.toast)
  },
  actions: {
    /**
     * Queues a notification. The text is a vue-i18n key, translated when rendered.
     * @param {string} messageKey translation key, e.g. 'notifications.shader_installed'
     * @param {'msg' | 'update' | 'error'} type
     * @param {Record<string, unknown>} [params] named interpolation values
     * @param {{ action?: string, sticky?: boolean }} [options] `action: 'retry_launch'` adds a
     *   Retry button; `sticky` keeps the message on screen until the player closes it
     */
    addNotification(messageKey, type = 'msg', params = {}, options = {}) {
      const id = `${Date.now()}-${nextId++}`
      const action = KNOWN_ACTIONS.has(options?.action) ? options.action : null
      const sticky = type === 'error' || options?.sticky === true
      this.notifications.push({
        id,
        messageKey,
        params,
        type,
        action,
        sticky,
        time: Date.now(),
        toast: true
      })
      if (!sticky) setTimeout(() => this.hideToast(id), TOAST_MS)
    },
    hideToast(id) {
      const notif = this.notifications.find((n) => n.id === id)
      if (notif) notif.toast = false
    },
    /** A new launch makes the failures of the previous one obsolete; they stay on the Notifications page. */
    hideLaunchErrors() {
      for (const n of this.notifications) {
        if (n.action === 'retry_launch' || SIGN_IN_FAILURE.test(n.messageKey)) n.toast = false
      }
    },
    removeNotification(id) {
      const index = this.notifications.findIndex((notif) => notif.id === id)
      if (index !== -1) {
        this.notifications.splice(index, 1)
      }
    },
    clear() {
      this.notifications.splice(0)
    }
  }
})
