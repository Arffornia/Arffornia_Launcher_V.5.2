<template>
  <section class="ui-sec lh-sec">
    <div class="ui-wrap">
      <div v-rv class="ui-sec-h" data-rv>
        <div>
          <div class="ui-eyebrow">{{ t('home.halls.eyebrow') }}</div>
          <h2 class="ui-h2">{{ t('home.halls.title') }}</h2>
        </div>
        <a class="ui-more" href="#" @click.prevent="openRankings">{{ t('home.halls.more') }}</a>
      </div>
      <div class="lh-halls">
        <div v-rv="countUp" class="ui-panel home-podium" data-rv>
          <div class="home-podium__head">
            <div class="home-podium__titles">
              <h3 class="ui-h3">{{ t('home.halls.podium_title') }}</h3>
            </div>
          </div>
          <div v-if="steps.length" class="home-podium__stage">
            <div class="home-slide is-on">
              <div
                v-for="(step, order) in steps"
                :key="step.player.name"
                class="home-pl"
                :class="`r${step.rank}`"
                :style="{ '--n': step.height }"
                :data-rank="step.rank"
              >
                <div class="home-pl__tower">
                  <i class="home-pl__beam"></i><i class="home-pl__pool"></i>
                  <img
                    v-for="row in step.height"
                    :key="row"
                    class="home-pl__block"
                    :style="{ '--i': row - 1, '--d': order * 40 + (row - 1) * 100 }"
                    :src="step.block"
                    alt=""
                  />
                  <McPlayer
                    class="home-pl__skin"
                    pose="body"
                    :uuid="step.player.uuid"
                    :name="step.player.name"
                    :style="{ '--d': order * 40 + step.height * 100 + 80 }"
                  />
                </div>
                <router-link class="home-pl__plate" :to="`/profile/${step.player.name}`">
                  <span
                    class="ui-hex ui-hex--sm"
                    :class="{ 'ui-hex--on': step.rank === 1 }"
                    :aria-label="t('home.halls.rank', { rank: step.rank })"
                    >{{ step.rank }}</span
                  >
                  <span
                    ><b>{{ step.player.name }}</b
                    ><small>{{
                      t('home.halls.points', {
                        value: formatNumber(shownPoints(step.rank), locale)
                      })
                    }}</small></span
                  >
                </router-link>
              </div>
            </div>
          </div>
          <div v-else-if="podium.loaded" class="ui-empty">
            <p>{{ t('home.halls.podium_empty') }}</p>
          </div>
        </div>

        <div v-rv class="ui-panel lh-friends" data-rv>
          <div class="lh-friends__head">
            <h3 class="ui-h3">{{ t('home.halls.online_title') }}</h3>
            <span v-if="server.state === 'open'" class="lh-count">{{
              t('home.halls.online_count', { online: server.online, max: server.max })
            }}</span>
          </div>
          <ul v-if="server.state === 'open' && server.players.length">
            <li
              v-for="player in server.players"
              :key="player.name"
              @click="openProfile(player.name)"
            >
              <McPlayer :uuid="player.uuid" :name="player.name" :px="3" />
              <span
                ><b>{{ player.name }}</b
                ><small class="is-game">{{ t('home.halls.in_game') }}</small></span
              >
            </li>
          </ul>
          <div v-else class="ui-empty">
            <span class="ui-hex"><img src="@res/img/icon/server/server.png" alt="" /></span>
            <p>{{ onlineEmpty }}</p>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import McPlayer from '../McPlayer.vue'
import { usePodiumStore } from '../../stores/podiumStore'
import { useServerStore } from '../../stores/serverStore'
import { currentEnvironment } from '../../js/environment'
import { formatNumber } from '../../js/format'
import brass from '@res/img/podium/create_brass_casing.png'
import andesite from '@res/img/podium/create_andesite_casing.png'
import copper from '@res/img/podium/create_copper_casing.png'

const COUNT_UP_MS = 630
// Podium order left to right: second, first, third.
const LAYOUT = [
  { rank: 2, height: 2, block: andesite },
  { rank: 1, height: 3, block: brass },
  { rank: 3, height: 1, block: copper }
]

const { t, locale } = useI18n()
const router = useRouter()
const podium = usePodiumStore()
const server = useServerStore()

const steps = computed(() =>
  LAYOUT.map((step) => ({ ...step, player: podium.bestPlayers[step.rank - 1] })).filter(
    (step) => step.player
  )
)
const valueOf = (rank) => Number(podium.bestPlayers[rank - 1]?.value) || 0
const counting = reactive({})
const shownPoints = (rank) => counting[rank] ?? valueOf(rank)

function countUp() {
  for (const { rank } of steps.value) {
    const end = valueOf(rank)
    if (!end) continue
    counting[rank] = 0
    setTimeout(() => {
      const start = performance.now()
      const step = (now) => {
        const p = Math.min(1, (now - start) / COUNT_UP_MS)
        counting[rank] = Math.round(end * (1 - Math.pow(1 - p, 3)))
        if (p < 1) requestAnimationFrame(step)
        else delete counting[rank]
      }
      requestAnimationFrame(step)
    }, 150)
  }
}

const onlineEmpty = computed(() => {
  if (server.state === 'closed') return t('home.halls.online_closed')
  if (server.state === 'unknown') return t('home.halls.online_unknown')
  if (server.online > 0) return t('home.halls.online_hidden', { online: server.online })
  return t('home.halls.online_empty')
})

const openProfile = (name) => router.push(`/profile/${name}`)
const openRankings = () =>
  window.api.openWebsite(`${currentEnvironment().website}/badges/scoreboard`)
</script>
