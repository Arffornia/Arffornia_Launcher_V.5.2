<template>
  <div class="ui-wrap profile lp lpf" :data-profile-state="status">
    <div v-if="status === 'signed_out'" class="ui-panel ui-empty lpf-empty" data-open>
      <span class="ui-hex"><img :src="steveHead" alt="" /></span>
      <p>{{ t('profile.state.signed_out') }}</p>
    </div>

    <template v-else>
      <section class="profile-banner ui-scene" aria-labelledby="profile-name" data-open>
        <div class="profile-banner__skin">
          <canvas
            v-show="viewer3d"
            ref="canvas"
            class="lpf-skin"
            role="img"
            :aria-label="t('profile.skin', { name: username })"
          ></canvas>
          <McPlayer
            v-if="!viewer3d"
            class="lpf-skin--css"
            pose="body"
            :uuid="player?.uuid || null"
            :name="username || undefined"
            :px="9"
          />
        </div>

        <div class="profile-banner__over">
          <div class="ui-eyebrow">{{ t('profile.kicker') }}</div>
          <h1 id="profile-name" class="profile-banner__name" data-profile-name>{{ username }}</h1>

          <div v-if="player" class="lpf-in">
            <ul
              v-if="!badges.private && badges.showcase?.length"
              class="profile-showcase"
              data-profile-showcase
              :aria-label="t('profile.badges.summary_title')"
            >
              <li v-for="badge in badges.showcase" :key="badge.id">
                <a :href="badgeUrl(badge)" :data-tip="badge.name" @click.prevent="openBadge(badge)">
                  <BadgeMedal :badge="badge" size="md" />
                </a>
              </li>
            </ul>

            <div class="profile-banner__tags" data-profile-tags>
              <span
                v-for="role in player.roles"
                :key="role.key"
                :class="['ui-tag', { 'profile-tag--hot': role.key === 'admin' }]"
                >{{ role.label }}</span
              >
              <span v-if="player.stage !== null" class="ui-tag">{{
                t('profile.stage_tag', { number: player.stage })
              }}</span>
              <span class="ui-tag">{{
                player.team ? t('profile.in_team') : t('profile.solo')
              }}</span>
              <span
                v-if="player.presence_visible"
                class="ui-tag"
                :data-profile-online="player.online ? 'true' : 'false'"
                ><i :class="['profile-dot', { 'profile-dot--on': player.online }]"></i
                >{{ player.online ? t('profile.online') : t('profile.offline') }}</span
              >
            </div>

            <dl class="profile-facts" data-profile-facts>
              <div>
                <dt>{{ t('profile.facts.team') }}</dt>
                <dd>
                  <template v-if="player.team"
                    ><PxIcon name="users" />{{ player.team.name }}</template
                  >
                  <template v-else>{{ t('profile.facts.no_team') }}</template>
                </dd>
              </div>
              <div>
                <dt>{{ t('profile.facts.working_on') }}</dt>
                <dd>
                  {{
                    player.progress_visible
                      ? player.objective || t('profile.facts.nothing_targeted')
                      : t('profile.private')
                  }}
                </dd>
              </div>
              <div>
                <dt>{{ t('profile.facts.joined') }}</dt>
                <dd>{{ formatLongDate(player.joined_at, locale) || '-' }}</dd>
              </div>
              <div v-if="player.presence_visible">
                <dt>{{ t('profile.facts.last_seen') }}</dt>
                <dd>
                  {{
                    player.last_seen
                      ? formatRelative(player.last_seen, locale)
                      : t('profile.facts.never_connected')
                  }}
                </dd>
              </div>
              <div v-if="player.money !== undefined">
                <dt>{{ t('profile.facts.money') }}</dt>
                <dd>{{ formatNumber(player.money, locale) }}</dd>
              </div>
              <div>
                <dt>{{ t('profile.facts.progress_points') }}</dt>
                <dd>{{ formatNumber(player.progress_points, locale) }}</dd>
              </div>
            </dl>
          </div>
          <div v-else-if="status === 'loading'" class="lpf-skel-lines" aria-busy="true">
            <i></i><i></i><i></i>
          </div>
        </div>

        <div v-if="player" class="profile-banner__acts">
          <button
            type="button"
            class="ui-btn ui-btn--ghost ui-btn--sm"
            :data-tip="t('profile.leaves')"
            data-profile-website
            @click="openWebsite('profile')"
          >
            {{ t('profile.on_website') }}
          </button>
          <button
            v-if="player.progress_visible"
            type="button"
            class="ui-btn ui-btn--primary ui-btn--sm"
            data-profile-progression
            @click="openProgression"
          >
            {{ own ? t('profile.my_progression') : t('profile.see_progression') }}
          </button>
        </div>
      </section>

      <div v-if="status === 'loading'" class="lpf-wait" aria-busy="true">
        <div class="ui-panel lpf-skel lpf-skel--tabs"></div>
        <div class="profile-tiles">
          <div v-for="i in 4" :key="i" class="ui-panel lpf-skel"></div>
        </div>
        <div class="profile-grid">
          <div class="ui-panel lpf-skel lpf-skel--tall"></div>
          <div class="ui-panel lpf-skel lpf-skel--tall"></div>
        </div>
      </div>

      <div
        v-else-if="status !== 'ready'"
        class="ui-panel ui-empty lpf-empty"
        data-open
        :data-profile-error="status"
      >
        <span class="ui-hex"><img :src="steveHead" alt="" /></span>
        <p>{{ t(`profile.state.${status}`) }}</p>
        <button v-if="status === 'error'" class="ui-btn ui-btn--ghost ui-btn--sm" @click="load">
          {{ t('profile.retry') }}
        </button>
      </div>

      <template v-else>
        <nav class="profile-tabs lpf-in" :aria-label="t('profile.tabs.label')">
          <a href="#" aria-current="page" @click.prevent="scrollTo('profile-name')">{{
            t('profile.tabs.overview')
          }}</a>
          <a href="#" @click.prevent="scrollTo('badges')">{{ t('profile.tabs.badges') }}</a>
          <template v-if="player.progress_visible">
            <a
              href="#"
              :data-tip="own ? null : t('profile.leaves')"
              @click.prevent="openProgression"
              >{{ t('profile.tabs.progression')
              }}<small v-if="!own" class="lpf-out">{{ OUT }}</small></a
            >
            <a href="#" :data-tip="t('profile.leaves')" @click.prevent="openWebsite('stats')"
              >{{ t('profile.tabs.stats') }}<small class="lpf-out">{{ OUT }}</small></a
            >
            <a
              v-if="player.team"
              href="#"
              :data-tip="t('profile.leaves')"
              @click.prevent="openWebsite('team')"
              >{{ t('profile.tabs.team') }}<small class="lpf-out">{{ OUT }}</small></a
            >
          </template>
          <a
            v-if="own"
            href="#"
            :data-tip="t('profile.leaves')"
            @click.prevent="openWebsite('privacy')"
            >{{ t('profile.tabs.settings') }}<small class="lpf-out">{{ OUT }}</small></a
          >
        </nav>

        <div
          class="profile-tiles lpf-in"
          :class="{ 'profile-tiles--public': player.keys_waiting === undefined }"
        >
          <div class="ui-panel ui-tile">
            <div class="ui-tile__label">
              <PxIcon name="flame" /><span>{{ t('profile.tiles.streak') }}</span>
            </div>
            <b class="ui-tile__value">{{ streak.day_streak }}</b>
            <span class="ui-tile__unit">{{
              t('profile.tiles.streak_unit', streak.day_streak)
            }}</span>
          </div>
          <div class="ui-panel ui-tile">
            <div class="ui-tile__label">
              <PxIcon name="trophy" /><span>{{ t('profile.tiles.best_streak') }}</span>
            </div>
            <b class="ui-tile__value">{{ streak.best_streak }}</b>
            <span class="ui-tile__unit">{{
              t('profile.tiles.best_unit', streak.best_streak)
            }}</span>
          </div>
          <div class="ui-panel ui-tile">
            <div class="ui-tile__label">
              <PxIcon name="cube" /><span>{{ t('profile.tiles.stage') }}</span>
            </div>
            <b class="ui-tile__value">{{ player.stage ?? '-' }}</b>
            <span class="ui-tile__unit">{{
              player.stage === null
                ? t('profile.private')
                : t('profile.tiles.stage_unit', {
                    total: Math.max(player.stage_total, player.stage)
                  })
            }}</span>
          </div>
          <div v-if="player.keys_waiting !== undefined" class="ui-panel ui-tile">
            <div class="ui-tile__label">
              <PxIcon name="key" /><span>{{ t('profile.tiles.keys') }}</span>
            </div>
            <b class="ui-tile__value">{{ player.keys_waiting }}</b>
            <span class="ui-tile__unit">{{ t('profile.tiles.keys_unit') }}</span>
          </div>
        </div>

        <div class="profile-grid">
          <div class="profile-col lpf-in">
            <section class="ui-panel profile-card" aria-labelledby="profile-week-title">
              <header class="profile-card__h">
                <h2 id="profile-week-title" class="ui-h3">{{ t('profile.week.title') }}</h2>
                <small>{{ t('profile.week.hint') }}</small>
              </header>
              <ol class="profile-week" data-streak-week>
                <li
                  v-for="day in streak.week"
                  :key="day.day"
                  :class="[
                    'profile-day',
                    { 'profile-day--done': day.done, 'profile-day--today': day.today }
                  ]"
                  :data-day="day.day"
                  :data-tip="day.title"
                >
                  <span class="profile-day__hex">
                    <PxIcon :name="day.icon" />
                    <PxIcon v-if="day.done" name="check" class="profile-day__check" />
                  </span>
                  <span class="profile-day__name">{{
                    day.today ? t('profile.week.today') : formatWeekday(day.date, locale)
                  }}</span>
                  <small>{{ day.done ? t('profile.week.claimed') : day.short }}</small>
                </li>
              </ol>
              <p class="profile-week__claim">
                {{
                  streak.today_claimed
                    ? t('profile.week.claimed_today')
                    : t('profile.week.claim_hint')
                }}
              </p>

              <template v-if="player.heatmap">
                <div class="profile-heat" role="img" :aria-label="t('profile.heatmap.label')">
                  <div
                    v-for="(week, w) in player.heatmap.weeks"
                    :key="w"
                    class="profile-heat__week"
                  >
                    <template v-for="(cell, d) in week" :key="d">
                      <i
                        v-if="cell === null"
                        class="profile-heat__day profile-heat__day--future"
                      ></i>
                      <i
                        v-else
                        :class="['profile-heat__day', `profile-heat__day--l${cell.level}`]"
                        :data-tip="
                          t('profile.heatmap.day', {
                            date: formatLongDate(cell.date, locale),
                            minutes: cell.minutes
                          })
                        "
                      ></i>
                    </template>
                  </div>
                </div>
                <div class="profile-heat__foot">
                  <span>{{ t('profile.heatmap.summary', player.heatmap.days_played) }}</span>
                  <span class="profile-heat__legend"
                    >{{ t('profile.heatmap.less') }}
                    <i class="profile-heat__day profile-heat__day--l0"></i
                    ><i class="profile-heat__day profile-heat__day--l1"></i
                    ><i class="profile-heat__day profile-heat__day--l2"></i
                    ><i class="profile-heat__day profile-heat__day--l3"></i>
                    {{ t('profile.heatmap.more') }}</span
                  >
                </div>
              </template>
            </section>

            <section class="ui-panel profile-card" aria-labelledby="profile-next-title">
              <header class="profile-card__h">
                <h2 id="profile-next-title" class="ui-h3">{{ t('profile.next.title') }}</h2>
                <a
                  v-if="player.progress_visible"
                  class="ui-eyebrow profile-more"
                  href="#"
                  @click.prevent="openProgression"
                  >{{ t('profile.next.open_tree') }} {{ ARROW }}</a
                >
              </header>
              <div class="profile-rows" data-profile-next>
                <div v-if="player.module" class="profile-mil" data-profile-module>
                  <span class="ui-hex ui-hex--lg"><PxIcon name="crate" /></span>
                  <div class="profile-mil__body">
                    <b>{{ t('profile.next.module', { number: player.module.stage }) }}</b>
                    <small>{{ t('profile.next.module_hint') }}</small>
                    <div class="profile-mil__bars">
                      <ProgressMeter
                        v-for="item in player.module.items"
                        :key="item.item"
                        :current="item.delivered"
                        :max="item.count"
                        :label="item.name"
                        :value="
                          t('profile.next.delivered', {
                            done: formatNumber(item.delivered, locale),
                            total: formatNumber(item.count, locale)
                          })
                        "
                      />
                    </div>
                  </div>
                </div>
                <div
                  v-for="milestone in player.next"
                  :key="milestone.key"
                  class="profile-mil"
                  :data-milestone="milestone.key"
                >
                  <span class="ui-hex ui-hex--lg">
                    <img
                      v-if="milestone.icon"
                      :src="milestone.icon"
                      alt=""
                      width="32"
                      height="32"
                      loading="lazy"
                    />
                    <PxIcon v-else name="star" />
                  </span>
                  <div class="profile-mil__body">
                    <b>{{ milestone.title }}</b>
                    <span v-if="milestone.targeted" class="profile-mil__tgt">{{
                      t('profile.next.targeted')
                    }}</span>
                    <small
                      >{{ itemList(milestone.items) }}{{ milestone.items.length ? ' · ' : ''
                      }}{{ t('profile.next.stage', { number: milestone.stage }) }}</small
                    >
                  </div>
                </div>
                <p v-if="!player.module && player.next.length === 0" class="profile-empty">
                  {{ player.progress_visible ? t('profile.next.none') : t('profile.next.hidden') }}
                </p>
              </div>
            </section>
          </div>

          <div class="profile-col lpf-in">
            <section
              class="ui-panel profile-card profile-badge-sum"
              aria-labelledby="profile-badge-sum-title"
              data-badge-summary
            >
              <header class="profile-card__h">
                <h2 id="profile-badge-sum-title" class="ui-h3">
                  {{ t('profile.badges.summary_title') }}
                </h2>
                <a
                  v-if="!badges.private"
                  class="ui-eyebrow profile-more"
                  href="#"
                  @click.prevent="scrollTo('badges')"
                  >{{ t('profile.badges.summary_open') }} {{ DOWN }}</a
                >
              </header>
              <p v-if="badges.private" class="profile-empty profile-badge-sum__body">
                {{ t('profile.badges.private') }}
              </p>
              <div v-else class="profile-badge-sum__body">
                <div class="profile-badges__score">
                  <b>{{ formatNumber(badges.score, locale) }}</b>
                  <span>{{ t('profile.badges.score') }}</span>
                </div>
                <ul v-if="badges.showcase?.length" class="profile-badge-sum__list">
                  <li v-for="badge in badges.showcase" :key="badge.id">
                    <a :href="badgeUrl(badge)" @click.prevent="openBadge(badge)">
                      <BadgeMedal :badge="badge" size="sm" decorative />
                      <span
                        ><b>{{ badge.name }}</b
                        ><small :class="['badge-tier', `badge-tier--${badge.tier}`]">{{
                          t(`profile.badges.tiers.${badge.tier}`)
                        }}</small></span
                      >
                    </a>
                  </li>
                </ul>
                <p v-else class="profile-empty">
                  {{
                    own
                      ? t('profile.badges.summary_empty')
                      : t('profile.badges.summary_empty_other')
                  }}
                </p>
                <p class="profile-badge-sum__foot">
                  {{ t('profile.badges.earned', badges.earned) }} ·
                  <a
                    href="#"
                    :data-tip="t('profile.leaves')"
                    @click.prevent="openWebsite('badges')"
                    >{{ t('profile.badges.summary_catalogue') }}</a
                  >
                </p>
              </div>
            </section>

            <section
              v-if="own"
              class="ui-panel ui-panel--lines profile-card profile-privacy"
              aria-labelledby="profile-privacy-title"
            >
              <header class="profile-card__h">
                <h2 id="profile-privacy-title" class="ui-h3">{{ t('profile.privacy.title') }}</h2>
                <small>{{ t('profile.privacy.only_you') }}</small>
              </header>
              <div class="profile-rows lpf-privacy">
                <p>{{ t('profile.privacy.text') }}</p>
                <button
                  type="button"
                  class="ui-btn ui-btn--ghost ui-btn--sm"
                  :data-tip="t('profile.leaves')"
                  @click="openWebsite('privacy')"
                >
                  {{ t('profile.privacy.manage') }}
                </button>
              </div>
            </section>

            <section class="ui-panel profile-card" aria-labelledby="profile-recent-title">
              <header class="profile-card__h">
                <h2 id="profile-recent-title" class="ui-h3">{{ t('profile.recent.title') }}</h2>
              </header>
              <ul class="profile-feed" data-profile-recent>
                <li v-for="(event, i) in player.recent" :key="i">
                  <img v-if="event.icon" :src="event.icon" alt="" width="34" height="34" />
                  <PxIcon v-else :name="event.type === 'stage_opened' ? 'trophy' : 'star'" />
                  <i18n-t :keypath="recentKey(event.type)" tag="span" scope="global">
                    <template #what>
                      <b v-if="event.type === 'module_delivered'"
                        >{{ event.count }} {{ event.item_name }}</b
                      >
                      <b v-else-if="event.type === 'milestone_completed'">{{ event.title }}</b>
                      <b v-else>{{ t('profile.recent.stage', { number: event.stage }) }}</b>
                    </template>
                  </i18n-t>
                  <time :datetime="event.at">{{
                    formatRelative(event.at, locale, { style: 'narrow' })
                  }}</time>
                </li>
                <li v-if="player.recent.length === 0" class="profile-empty">
                  {{
                    player.progress_visible ? t('profile.recent.none') : t('profile.next.hidden')
                  }}
                </li>
              </ul>
            </section>
          </div>
        </div>

        <ProfileBadgeWall :badges="badges" />
      </template>
    </template>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import * as skinview3d from 'skinview3d'
import McPlayer from '../components/McPlayer.vue'
import PxIcon from '../components/PxIcon.vue'
import BadgeMedal from '../components/profile/BadgeMedal.vue'
import ProgressMeter from '../components/profile/ProgressMeter.vue'
import ProfileBadgeWall from '../components/profile/ProfileBadgeWall.vue'
import { useUserStore } from '../stores/userStore'
import { useShellStore } from '../stores/shellStore'
import { NotFoundError, fetchProfileOverview } from '../js/arfforniaApi'
import { currentEnvironment } from '../js/environment'
import { formatNumber } from '../js/format'
import { formatLongDate, formatRelative, formatWeekday } from '../js/profileView'
import { skinUrl } from '../js/mcSkin'
import steveHead from '@res/img/steve_head.png'

const ARROW = '→'
const DOWN = '↓'
const OUT = '↗'
const RECENT_KEYS = {
  module_delivered: 'profile.recent.delivered',
  milestone_completed: 'profile.recent.completed',
  stage_opened: 'profile.recent.stage_opened'
}
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const shell = useShellStore()
// Shown at once on the next visit, while the page is fetched again. The API answers in the UI language.
const { lastProfiles } = userStore
const cacheKey = () => `${locale.value}/${username.value}`

const username = computed(() => route.params.username || userStore.username || '')
const own = computed(() => !!userStore.username && username.value === userStore.username)
const player = ref(null)
const status = ref('loading')
const canvas = ref(null)
const viewer3d = ref(false)
let viewer = null

const streak = computed(() => player.value?.streak ?? { week: [] })
const badges = computed(() => player.value?.badges ?? { private: true })

const recentKey = (type) => RECENT_KEYS[type] ?? RECENT_KEYS.stage_opened
const itemList = (items) => items.map((item) => `${item.count} ${item.name}`).join(', ')

let loadId = 0
async function load() {
  const id = ++loadId
  player.value = lastProfiles.get(cacheKey()) ?? null
  if (!username.value) {
    status.value = 'signed_out'
    return
  }
  status.value = player.value ? 'ready' : 'loading'
  await nextTick()
  showSkin()
  try {
    const key = cacheKey()
    const data = await fetchProfileOverview(username.value)
    if (id !== loadId) return
    lastProfiles.set(key, data)
    player.value = data
    status.value = 'ready'
  } catch (error) {
    if (id !== loadId) return
    if (status.value === 'ready' && !(error instanceof NotFoundError)) {
      window.api.logger('warn', `Failed to refresh the profile: ${error}`)
      return
    }
    status.value = error instanceof NotFoundError ? 'not_found' : 'error'
    if (status.value === 'not_found') {
      lastProfiles.delete(cacheKey())
      player.value = null
    }
    if (status.value === 'error')
      window.api.logger('error', `Failed to fetch the profile: ${error}`)
  }
  showSkin()
}

let shownSkin = null
async function showSkin() {
  if (!canvas.value) return
  const url = skinUrl(player.value?.uuid, username.value || 'MHF_Steve')
  if (url === shownSkin) return
  shownSkin = url
  try {
    if (!viewer) {
      viewer = new skinview3d.SkinViewer({ canvas: canvas.value, width: 220, height: 320 })
      setAnimation(shell.animations)
      viewer.controls.enableZoom = false
    }
    await viewer.loadSkin(url).catch(() => viewer?.loadSkin(skinUrl(null, 'MHF_Steve')))
    // The flat player stays until the 3D one has its skin: an empty canvas would flash.
    if (viewer) viewer3d.value = true
  } catch (error) {
    // No WebGL (old GPU, disabled hardware acceleration, headless CI): the CSS player stands in.
    window.api.logger('warn', `Skin viewer unavailable: ${error}`)
    viewer3d.value = false
  }
}

function setAnimation(on) {
  viewer.animation = on ? new skinview3d.WalkingAnimation() : null
  if (viewer.animation) viewer.animation.speed = 0.5
}

const WEBSITE_PATHS = {
  profile: (name) => `/profile/${name}`,
  privacy: (name) => `/profile/${name}#privacy`,
  progression: (name) => `/progression/${name}`,
  stats: (name) => `/progression/${name}/stats`,
  team: (name) => `/progression/${name}/team`,
  badges: () => '/badges'
}

function openWebsite(page) {
  const path = WEBSITE_PATHS[page](encodeURIComponent(username.value))
  window.api.openWebsite(`${currentEnvironment().website}${path}`)
}

function openProgression() {
  if (own.value) router.push('/stages')
  else openWebsite('progression')
}

const badgeUrl = (badge) => `${currentEnvironment().website}/badges/${encodeURIComponent(badge.id)}`

function openBadge(badge) {
  window.api.openWebsite(badgeUrl(badge))
}

function scrollTo(id) {
  document.getElementById(id)?.scrollIntoView({
    behavior: shell.animations ? 'smooth' : 'auto',
    block: 'start'
  })
}

watch(username, load)
watch(
  () => shell.animations,
  (on) => {
    if (viewer) setAnimation(on)
  }
)
onMounted(load)
onBeforeUnmount(() => {
  viewer?.dispose()
  viewer = null
})
</script>
