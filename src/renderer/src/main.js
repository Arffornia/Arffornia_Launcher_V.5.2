// main.js
import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import i18n from './i18n/translator'
import { loadEnvironment } from './js/environment'
import { vReveal } from './js/reveal'
import { installUiSounds } from './js/uiSoundWiring'
import { useSoundStore } from './stores/soundStore'
import { useNotificationStore } from './stores/notificationStore'

import './assets/tokens.css'
import './assets/site/ui.css'
import './assets/site/home.css'
import './assets/launcher.css'
import './assets/pages.css'
import './assets/stages.css'
import './assets/global.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.use(i18n)
app.directive('rv', vReveal)

const sound = useSoundStore(pinia)
sound.start()
sound.loadPreferences()
installUiSounds(sound, { router, notifications: useNotificationStore(pinia) })

loadEnvironment().finally(() => app.mount('#app'))
