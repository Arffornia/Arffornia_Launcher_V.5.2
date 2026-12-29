<template>
  <div class="lp lst">
    <header class="lst-head" data-open>
      <div>
        <div class="ui-eyebrow">{{ t('stages.eyebrow') }}</div>
        <h2 class="ui-h2">{{ t('stages.title') }}</h2>
      </div>
      <div class="lst-actions">
        <button
          v-if="status === 'ready'"
          class="lst-search"
          type="button"
          aria-keyshortcuts="Control+K"
          @click="handle?.openSearch()"
        >
          <svg viewBox="0 0 24 24">
            <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4" />
          </svg>
          <span>{{ t('stages.search') }}</span>
          <kbd>{{ t('stages.search_key') }}</kbd>
        </button>
        <button
          v-if="status === 'ready' && next"
          class="ui-btn ui-btn--sm lst-next-btn"
          :class="drawerOpen ? 'ui-btn--primary' : 'ui-btn--ghost'"
          type="button"
          :aria-expanded="String(drawerOpen)"
          aria-controls="lst-drawer"
          @click="toggleDrawer"
        >
          {{ t('stages.next.button', { n: next.length }) }}
        </button>
        <a class="ui-more" href="#" @click.prevent="openWebsite">{{ t('stages.website') }}</a>
      </div>
    </header>

    <section v-if="summary" class="ui-panel lst-sum" data-open>
      <span class="lst-sum__hex" aria-hidden="true">{{ summary.stage }}</span>
      <div class="lst-sum__stage">
        <div class="lst-sum__line">
          <b>{{ t('stages.summary.stage', { n: summary.stage }) }}</b>
          <span>{{
            t('stages.summary.milestones', { done: summary.done, total: summary.total })
          }}</span>
        </div>
        <div class="lst-bar" role="presentation">
          <i :style="{ width: `${summary.pctDone}%` }"></i>
          <span class="lst-bar__tick" :style="{ left: `${summary.pct}%` }"></span>
        </div>
        <small>{{ summary.hint }}</small>
      </div>
      <div v-if="summary.module.length" class="lst-sum__mod">
        <small class="lst-sum__label">{{ summary.moduleLabel }}</small>
        <ul>
          <li
            v-for="d in summary.module"
            :key="d.item"
            :class="{ 'is-full': d.have >= d.need }"
            :data-tip="itemName(d.item)"
          >
            <img v-if="icon(d.item)" :src="icon(d.item)" alt="" />
            <span v-else class="lst-sum__fallback">{{ itemName(d.item).slice(0, 2) }}</span>
            <span class="lst-sum__count"
              >{{ formatCount(d.have) }} / {{ formatCount(d.need) }}</span
            >
            <span class="lst-bar lst-bar--thin"
              ><i :style="{ width: `${(100 * d.have) / d.need}%` }"></i
            ></span>
          </li>
        </ul>
      </div>
      <ol class="lst-sum__phases" :aria-label="t('stages.summary.stage', { n: summary.stage })">
        <li
          v-for="s in summary.stages"
          :key="s"
          :class="{ 'is-done': s < summary.stage, 'is-on': s === summary.stage }"
        >
          {{ s }}
        </li>
      </ol>
    </section>

    <section v-else-if="status === 'ready'" class="ui-panel lst-sum lst-sum--note" data-open>
      <span class="ui-hex ui-hex--sm"><img :src="stagesIcon" alt="" /></span>
      <p>{{ mode === 'signed_out' ? t('stages.catalog.signed_out') : t('stages.catalog.new') }}</p>
      <button
        v-if="mode === 'signed_out'"
        class="ui-btn ui-btn--primary ui-btn--sm"
        type="button"
        @click="userStore.login()"
      >
        {{ t('stages.sign_in') }}
      </button>
    </section>

    <div class="ui-panel lst-view" :data-state="status" data-open>
      <div ref="host" class="lst-graph" :class="{ 'is-hidden': status !== 'ready' }"></div>

      <aside
        v-if="status === 'ready' && next"
        id="lst-drawer"
        class="lst-drawer"
        :class="{ 'is-open': drawerOpen }"
        :aria-hidden="String(!drawerOpen)"
        :inert="!drawerOpen"
      >
        <header class="lst-drawer__head">
          <div>
            <h3 class="ui-h3">{{ t('stages.next.title') }}</h3>
            <small>{{ t('stages.next.text') }}</small>
          </div>
          <button
            class="lst-drawer__close"
            type="button"
            :aria-label="t('stages.next.close')"
            :data-tip="t('stages.next.close')"
            @click="drawerOpen = false"
          >
            <svg viewBox="0 0 16 16"><path d="m4 4 8 8M12 4l-8 8" /></svg>
          </button>
        </header>
        <p v-if="!next.length" class="lst-drawer__empty">{{ t('stages.next.empty') }}</p>
        <ol v-else class="lst-drawer__list">
          <li v-for="m in next" :key="m.key">
            <button type="button" @click="flyTo(m.key)">
              <span class="lst-drawer__icon">
                <img v-if="m.item && icon(m.item)" :src="icon(m.item)" alt="" />
              </span>
              <span class="lst-drawer__txt">
                <b>{{ m.title }}</b>
                <small>{{ t('stages.next.stage', { n: m.stage }) }}</small>
              </span>
            </button>
          </li>
        </ol>
      </aside>

      <div v-if="status === 'loading'" class="lst-view__over" aria-busy="true">
        <span class="lst-spinner" aria-hidden="true"></span>
        <span>{{ t('stages.loading') }}</span>
      </div>

      <div v-else-if="status === 'error'" class="ui-empty lst-view__over lst-state">
        <span class="ui-hex"><img :src="stagesIcon" alt="" /></span>
        <h3 class="ui-h3">{{ t('stages.state.error.title') }}</h3>
        <p>{{ t('stages.state.error.text') }}</p>
        <button class="ui-btn ui-btn--ghost ui-btn--sm" type="button" @click="load">
          {{ t('stages.retry') }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useUserStore } from '../stores/userStore'
import { useShellStore } from '../stores/shellStore'
import { currentEnvironment } from '../js/environment'
import {
  loadIcons,
  loadModel,
  loadPlayerState,
  moduleProgress,
  nextMilestones,
  stageProgress
} from '../js/progression'
import { frameView } from '../js/stagesView'
import { mountProgressionGraph, humanItem } from '../vendor/progression-graph/index.ts'
import stagesIcon from '@res/img/icon/stages/stages-tree.svg'

// From this width the "what you can do now" drawer opens by itself: it leaves room for the tree.
const DRAWER_OPEN_MIN_WIDTH = 1500

const { t, locale } = useI18n()
const userStore = useUserStore()
const shell = useShellStore()

const host = ref(null)
const status = ref('loading')
const mode = ref(null)
const data = shallowRef(null)
const drawerOpen = ref(false)
const handle = shallowRef(null)
let unframe = () => {}

const icon = (item) => data.value?.icon(item) ?? null
const itemName = (item) => humanItem(item)
const formatCount = (n) => new Intl.NumberFormat(locale.value).format(n)

const next = computed(() =>
  data.value?.state ? nextMilestones(data.value.snapshot, data.value.state, locale.value) : null
)

const summary = computed(() => {
  const d = data.value
  if (!d?.state) return null
  const progress = stageProgress(d.snapshot, d.state)
  if (!progress) return null
  const stage = progress.stage.number
  const pct = Math.round(progress.stage.threshold * 100)
  const isLast = stage >= d.snapshot.stages.length
  const hint = progress.thresholdMet
    ? t('stages.summary.met', { pct, next: stage + 1 })
    : t('stages.summary.left', { left: progress.needed - progress.done, pct, next: stage + 1 })
  return {
    stage,
    done: progress.done,
    total: progress.total,
    pct,
    pctDone: progress.total ? (100 * progress.done) / progress.total : 0,
    hint: isLast ? t('stages.summary.last') : hint,
    module: moduleProgress(progress.stage, d.state),
    moduleLabel: t('stages.summary.module', { n: stage + 1 }),
    stages: d.snapshot.stages.map((s) => s.number)
  }
})

let loads = 0
async function load() {
  const run = ++loads
  status.value = 'loading'
  const name = userStore.isAuth ? userStore.username : null
  try {
    const [snapshot, iconOf, player] = await Promise.all([
      loadModel(),
      loadIcons(),
      name ? loadPlayerState(name) : null
    ])
    if (run !== loads) return
    data.value = {
      snapshot,
      icon: iconOf,
      state: player?.state ?? null,
      target: player?.target ?? null
    }
    mode.value = !name ? 'signed_out' : player ? 'player' : 'new'
    drawerOpen.value = mode.value === 'player' && window.innerWidth >= DRAWER_OPEN_MIN_WIDTH
    status.value = 'ready'
    await nextTick()
    mount()
  } catch (err) {
    if (run !== loads) return
    window.api.logger('error', `Paliers: ${err?.message ?? err}`)
    status.value = 'error'
  }
}

function mount() {
  const d = data.value
  if (!d || !host.value) return
  unframe()
  handle.value?.destroy()
  handle.value = mountProgressionGraph(host.value, {
    snapshot: d.snapshot,
    state: d.state,
    target: d.target,
    locale: locale.value === 'fr' ? 'fr' : 'en',
    theme: shell.theme === 'light' ? 'light' : 'dark',
    icon: d.icon,
    brand: false,
    searchButton: false,
    deepLink: false,
    onThemeChange: () => {},
    onSelect: (key) => {
      if (key) drawerOpen.value = false
    }
  })
  for (const tool of host.value.querySelectorAll('.arf-pg__tool[title]')) {
    tool.dataset.tip = tool.title
    tool.removeAttribute('title')
  }
  unframe = frameView(handle.value, host.value, d.snapshot, d.state)
}

function toggleDrawer() {
  drawerOpen.value = !drawerOpen.value
  if (drawerOpen.value) handle.value?.select(null)
}

function flyTo(key) {
  unframe()
  drawerOpen.value = false
  handle.value?.focus(key)
}

// Escape closes the drawer, the mods menu (the viewer does it), the goal panel, then removes the filter, and
// only then goes back (MainLayout).
function onKeydown(event) {
  if (event.key !== 'Escape' || event.target.closest?.('.arf-pg__palette')) return
  if (drawerOpen.value) drawerOpen.value = false
  else if (host.value?.querySelector('.arf-pg__menu:not([hidden])')) return
  else if (host.value?.querySelector('.arf-pg__panel:not([hidden])')) handle.value?.select(null)
  else if (host.value?.querySelector('.arf-pg__filter:not([hidden])'))
    handle.value?.showGraphs(null)
  else return
  event.preventDefault()
}

function openWebsite() {
  const website = currentEnvironment().website
  const name = userStore.isAuth && userStore.username
  window.api.openWebsite(
    name ? `${website}/progression/${encodeURIComponent(name)}` : `${website}/progression`
  )
}

watch(
  () => shell.theme,
  (theme) => handle.value?.setTheme(theme === 'light' ? 'light' : 'dark')
)
watch(locale, () => status.value === 'ready' && mount())
watch(
  () => userStore.isAuth && userStore.username,
  () => load()
)

onMounted(() => {
  window.addEventListener('keydown', onKeydown, true)
  load()
})
onBeforeUnmount(() => {
  loads++
  window.removeEventListener('keydown', onKeydown, true)
  unframe()
  handle.value?.destroy()
})
</script>
