// main.js
import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import i18n from './i18n/translator'
import { loadEnvironment } from './js/environment'
import { vReveal } from './js/reveal'
import { installAppFeel } from './js/appFeel'

import './assets/tokens.css'
import './assets/site/theme.css'
import './assets/launcher-theme.css'
import './assets/site/ui.css'
import './assets/site/home.css'
import './assets/site/profile.css'
import './assets/site/badges.css'
import './assets/launcher.css'
import './assets/pages.css'
import './assets/stages.css'
import './assets/global.css'
import './assets/app-feel.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)
app.use(i18n)
installAppFeel()
app.directive('rv', vReveal)

loadEnvironment().finally(() => app.mount('#app'))
