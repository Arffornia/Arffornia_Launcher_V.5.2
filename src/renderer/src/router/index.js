import { createRouter, createWebHashHistory } from 'vue-router'
import MainLayout from '../components/MainLayout.vue'
import Home from '../pages/Home.vue'
import Settings from '../pages/Settings.vue'
import Profile from '../pages/Profile.vue'
import Highlight from '../pages/Highlight.vue'
import Notification from '../pages/Notification.vue'
import Shaders from '../pages/Shaders.vue'
import Stages from '../pages/Stages.vue'

// legacy: pages not restyled for the new shell yet; they keep their dark layout.
const routes = [
  {
    path: '/',
    component: MainLayout,
    children: [
      { path: '', name: 'home', component: Home },
      { path: 'stages', name: 'stages', component: Stages },
      { path: 'settings', name: 'settings', component: Settings, meta: { legacy: true } },
      {
        path: 'profile/:username?',
        name: 'profile',
        component: Profile,
        props: true,
        meta: { legacy: true }
      },
      { path: 'notification', name: 'notifs', component: Notification, meta: { legacy: true } },
      { path: 'highlight', name: 'highlight', component: Highlight, meta: { legacy: true } },
      { path: 'shaders', name: 'shaders', component: Shaders, meta: { legacy: true } }
    ]
  }
]

const router = createRouter({
  // Hash history: the app is loaded from file://, where a path-based URL breaks on reload.
  history: createWebHashHistory(),
  routes
})

export default router
