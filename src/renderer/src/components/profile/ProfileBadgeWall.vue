<template>
  <section
    id="badges"
    class="ui-panel profile-card profile-badges"
    aria-labelledby="profile-badges-title"
    data-badge-wall
    data-open
  >
    <header class="profile-card__h">
      <h2 id="profile-badges-title" class="ui-h3">{{ t('profile.badges.title') }}</h2>
      <a
        class="ui-eyebrow profile-more"
        :href="catalogueUrl"
        :title="t('profile.leaves')"
        @click.prevent="openCatalogue"
        >{{ t('profile.badges.all_badges') }} {{ ARROW }}</a
      >
    </header>

    <p v-if="badges.private" class="profile-empty">{{ t('profile.badges.private') }}</p>
    <template v-else>
      <div class="profile-badges__sum">
        <div class="profile-badges__score">
          <b data-badge-score>{{ formatNumber(badges.score, locale) }}</b>
          <span>{{ t('profile.badges.score') }}</span>
        </div>
        <p>
          {{ t('profile.badges.earned', badges.earned) }}
          <template v-if="badges.secrets_left > 0">
            · {{ t('profile.badges.secrets_left', badges.secrets_left) }}
          </template>
        </p>
      </div>

      <div class="profile-badges__tools">
        <div class="badges__chips" role="group" :aria-label="t('profile.badges.categories_label')">
          <button
            type="button"
            class="ui-chip"
            :aria-pressed="filter === '' ? 'true' : 'false'"
            data-badge-filter=""
            @click="filter = ''"
          >
            {{ t('profile.badges.all') }}<i>{{ cards.length }}</i>
          </button>
          <button
            v-for="(list, category) in categories"
            :key="category"
            type="button"
            class="ui-chip"
            :aria-pressed="filter === category ? 'true' : 'false'"
            :data-badge-filter="category"
            @click="filter = category"
          >
            {{ t(`profile.badges.categories.${category}`) }}<i>{{ list.length }}</i>
          </button>
        </div>
        <label class="profile-badges__sort">
          <span>{{ t('profile.badges.sort') }}</span>
          <select v-model="sort" class="ui-input" data-badge-sort>
            <option v-for="mode in SORTS" :key="mode" :value="mode">
              {{ t(`profile.badges.sort_${mode}`) }}
            </option>
          </select>
        </label>
      </div>

      <div class="badges__grid profile-badges__grid" data-badge-list>
        <BadgeCard v-for="card in shown" :key="card.id" :badge="card" />
      </div>

      <p v-if="!badges.rarity_shown" class="badges__note">
        {{ t('profile.badges.rarity_later', { count: badges.rarity_min_eligible }) }}
      </p>
    </template>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import BadgeCard from './BadgeCard.vue'
import { badgeCards, sortBadges } from '../../js/profileView'
import { currentEnvironment } from '../../js/environment'
import { formatNumber } from '../../js/format'

const ARROW = '→'
const SORTS = ['catalogue', 'date', 'rarity']
const props = defineProps({ badges: { type: Object, required: true } })
const { t, locale } = useI18n()

const filter = ref('')
const sort = ref('catalogue')
const categories = computed(() =>
  Array.isArray(props.badges.categories) ? {} : props.badges.categories || {}
)
const cards = computed(() => badgeCards(props.badges.categories))
const shown = computed(() =>
  sortBadges(cards.value, sort.value).filter(
    (card) => filter.value === '' || card.category === filter.value
  )
)
const catalogueUrl = computed(() => `${currentEnvironment().website}/badges`)

function openCatalogue() {
  window.api.openWebsite(catalogueUrl.value)
}
</script>
