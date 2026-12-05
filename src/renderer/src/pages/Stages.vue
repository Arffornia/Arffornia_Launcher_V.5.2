<template>
  <div class="ui-wrap lp lst">
    <div class="ui-sec-h" data-open>
      <div>
        <div class="ui-eyebrow">{{ t('stages.eyebrow') }}</div>
        <h2 class="ui-h2">{{ t('stages.title') }}</h2>
      </div>
      <a v-if="userStore.username" class="ui-more" href="#" @click.prevent="openWebsite">{{
        t('stages.website')
      }}</a>
    </div>

    <div v-if="status === 'loading'" class="lst-loading" data-open aria-busy="true">
      <div class="ui-panel lst-skel"></div>
      <div class="ui-panel lst-skel lst-skel--row"></div>
      <span class="ui-visually-hidden">{{ t('common.loading') }}</span>
    </div>

    <div v-else-if="status !== 'ready'" class="ui-empty lst-state" data-open>
      <span class="ui-hex"><img :src="stagesIcon" alt="" /></span>
      <h3 class="ui-h3">{{ t(`stages.state.${status}.title`) }}</h3>
      <p>{{ t(`stages.state.${status}.text`) }}</p>
      <button
        v-if="status === 'signed_out'"
        class="ui-btn ui-btn--primary ui-btn--sm"
        @click="userStore.login()"
      >
        {{ t('stages.state.signed_out.action') }}
      </button>
      <button v-else-if="status === 'error'" class="ui-btn ui-btn--ghost ui-btn--sm" @click="load">
        {{ t('stages.state.error.action') }}
      </button>
    </div>

    <template v-else>
      <div class="lst-top">
        <section class="ui-panel ui-panel--lines lst-now" data-open>
          <div class="lst-now__head">
            <span class="ui-hex ui-hex--on lst-now__hex">{{ data.current.number }}</span>
            <div>
              <div class="lst-kicker">{{ t('stages.current') }}</div>
              <h3 class="ui-h3 lst-now__title">
                {{ t('stages.stage', { number: data.current.number }) }}
              </h3>
            </div>
            <div class="lst-now__count">
              <b>{{ data.completed }}</b>
              <small>{{ t('stages.completed_total', { total: data.totalMilestones }) }}</small>
            </div>
          </div>
          <div class="ui-meter">
            <div class="ui-meter__cap">
              <span>{{ t('stages.milestones_done') }}</span>
              <b>{{ data.current.done }} / {{ data.current.total }}</b>
            </div>
            <div class="ui-bar lst-bar">
              <i :style="{ width: `${Math.round(data.current.ratio * 100)}%` }"></i>
              <em
                class="lst-bar__goal"
                :style="{ left: `${Math.round(data.current.threshold * 100)}%` }"
              ></em>
            </div>
            <p class="lst-goal">
              {{
                data.current.remaining
                  ? t('stages.remaining', {
                      count: data.current.remaining,
                      percent: Math.round(data.current.threshold * 100)
                    })
                  : t('stages.threshold_met')
              }}
            </p>
          </div>
          <div v-if="data.current.module.length" class="lst-module">
            <div class="lst-kicker">
              {{ t('stages.delivery', { number: data.current.number + 1 }) }}
            </div>
            <ul>
              <li v-for="entry in data.current.module" :key="entry.item">
                <span class="lst-item">
                  <img v-if="entry.image" :src="entry.image" alt="" />
                  <i v-else></i>
                </span>
                <span class="ui-meter ui-meter--sm">
                  <span class="ui-meter__cap">
                    <span>{{ entry.label }}</span>
                    <b
                      >{{ formatNumber(entry.delivered, locale) }} /
                      {{ formatNumber(entry.count, locale) }}</b
                    >
                  </span>
                  <span class="ui-bar"
                    ><i :style="{ width: `${share(entry.delivered, entry.count)}%` }"></i
                  ></span>
                </span>
              </li>
            </ul>
          </div>
        </section>

        <section class="ui-panel lst-next" data-open>
          <h3 class="ui-h3">{{ t('stages.next_title') }}</h3>
          <p class="lst-sub">{{ t('stages.next_sub') }}</p>
          <ul v-if="data.next.length">
            <li v-for="m in data.next.slice(0, 5)" :key="m.key">
              <span class="lst-item lst-item--hex">
                <img v-if="m.unlock?.image" :src="m.unlock.image" alt="" />
                <i v-else></i>
              </span>
              <span class="lst-next__txt">
                <b>{{ m.title }}</b>
                <small v-if="m.unlock">{{ t('stages.unlocks', { item: m.unlock.label }) }}</small>
              </span>
            </li>
          </ul>
          <p v-else class="lst-sub">{{ t('stages.next_empty') }}</p>
          <p v-if="data.next.length > 5" class="lst-more">
            {{ t('stages.next_more', { count: data.next.length - 5 }) }}
          </p>
        </section>
      </div>

      <section class="ui-panel lst-track" data-open :aria-label="t('stages.track')">
        <ol>
          <li
            v-for="stage in data.stages"
            :key="stage.number"
            :class="[`is-${stage.status}`, { 'is-picked': picked === stage.number }]"
          >
            <button
              class="lst-node"
              :aria-pressed="String(picked === stage.number)"
              :aria-label="
                t('stages.node_label', {
                  number: stage.number,
                  state: t(`stages.status.${stage.status}`),
                  done: stage.done,
                  total: stage.total
                })
              "
              @click="picked = stage.number"
            >
              <span>{{ stage.number }}</span>
            </button>
            <small>{{ stage.done }}/{{ stage.total }}</small>
          </li>
        </ol>
      </section>

      <section class="lst-list">
        <div class="ui-sec-h">
          <div>
            <div class="ui-eyebrow">{{ t(`stages.status.${shown.status}`) }}</div>
            <h3 class="ui-h2 lst-list__h">
              {{ t('stages.list_title', { number: shown.number }) }}
            </h3>
          </div>
          <span class="lst-legend">
            <i class="is-available"></i>{{ t('stages.milestone.available') }} <i class="is-done"></i
            >{{ t('stages.milestone.done') }} <i class="is-locked"></i
            >{{ t('stages.milestone.locked') }}
          </span>
        </div>
        <div :key="shown.number" class="lst-grid">
          <article
            v-for="(m, index) in shown.milestones"
            :key="m.key"
            class="ui-panel lst-ms"
            :class="`is-${m.state}`"
            :style="{ animationDelay: `${Math.min(index, 12) * 30}ms` }"
            :title="m.description || null"
          >
            <span class="lst-item lst-item--hex">
              <img v-if="m.unlock?.image" :src="m.unlock.image" alt="" />
              <i v-else></i>
            </span>
            <span class="lst-ms__txt">
              <b>{{ m.title }}</b>
              <small v-if="m.unlock">{{ t('stages.unlocks', { item: m.unlock.label }) }}</small>
            </span>
            <span class="lst-ms__state">{{ t(`stages.milestone.${m.state}`) }}</span>
          </article>
          <p v-if="!shown.milestones.length" class="lst-sub">{{ t('stages.list_empty') }}</p>
        </div>
      </section>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useUserStore } from '../stores/userStore'
import {
  NotFoundError,
  fetchPlayerProgressionState,
  fetchPlayerStages,
  fetchProfileByName,
  fetchProgressionModel
} from '../js/arfforniaApi'
import { buildProgression, unlockImages } from '../js/progression'
import { currentEnvironment } from '../js/environment'
import { formatNumber } from '../js/format'
import stagesIcon from '@res/img/icon/stages/stages-tree.svg'

const { t, locale } = useI18n()
const userStore = useUserStore()

const status = ref(userStore.username ? 'loading' : 'signed_out')
const raw = ref(null)
const picked = ref(null)

const data = computed(() => raw.value && buildProgression({ ...raw.value, locale: locale.value }))
const shown = computed(
  () => data.value?.stages.find((s) => s.number === picked.value) ?? data.value?.current
)

const share = (part, whole) => (whole ? Math.min(100, Math.round((part / whole) * 100)) : 0)

let loadId = 0
async function load() {
  const name = userStore.username
  const id = ++loadId
  if (!name) {
    status.value = 'signed_out'
    return
  }
  status.value = 'loading'
  try {
    const profile = await fetchProfileByName(name)
    if (typeof profile?.uuid !== 'string') throw new NotFoundError('No uuid in the profile.')
    const [model, state, stages] = await Promise.all([
      fetchProgressionModel(),
      fetchPlayerProgressionState(profile.uuid),
      fetchPlayerStages(profile.uuid).catch(() => null)
    ])
    if (id !== loadId) return
    raw.value = { model, state, images: unlockImages(stages) }
    picked.value = Number(state.open_stage) || 1
    status.value = 'ready'
  } catch (error) {
    if (id !== loadId) return
    status.value = error instanceof NotFoundError ? 'no_progression' : 'error'
    if (status.value === 'error') window.api.logger('error', `Failed to load the stages: ${error}`)
  }
}

function openWebsite() {
  const name = encodeURIComponent(userStore.username)
  window.api.openWebsite(`${currentEnvironment().website}/progression/${name}`)
}

watch(() => userStore.username, load)
onMounted(load)
</script>
