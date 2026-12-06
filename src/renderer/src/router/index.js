import { createRouter, createWebHashHistory } from 'vue-router'
import MainLayout from '../components/MainLayout.vue'
import Home from '../pages/Home.vue'
import Settings from '../pages/Settings.vue'
import Profile from '../pages/Profile.vue'
import Highlight from '../pages/Highlight.vue'
import Notification from '../pages/Notification.vue'
import Shaders from '../pages/Shaders.vue'
import Stages from '../pages/Stages.vue'

const routes = [
  {
    path: '/',
    component: MainLayout,
    children: [
      { path: '', name: 'home', component: Home },
      { path: 'stages', name: 'stages', component: Stages },
      { path: 'settings', name: 'settings', component: Settings },
      {
        path: 'profile/:username?',
        name: 'profile',
        component: Profile,
        props: true
      },
      { path: 'notification', name: 'notifs', component: Notification },
      { path: 'highlight', name: 'highlight', component: Highlight },
      { path: 'shaders', name: 'shaders', component: Shaders }
    ]
  }
]

const router = createRouter({
  // Hash history: the app is loaded from file://, where a path-based URL breaks on reload.
  history: createWebHashHistory(),
  routes
})

export default router
