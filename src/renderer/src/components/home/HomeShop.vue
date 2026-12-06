<template>
  <section class="ui-sec lh-sec">
    <div class="ui-wrap">
      <div v-rv class="ui-sec-h" data-rv>
        <div>
          <div class="ui-eyebrow">{{ t('home.shop.eyebrow') }}</div>
          <h2 class="ui-h2">{{ t('home.shop.title') }}</h2>
        </div>
        <a class="ui-more" href="#" @click.prevent="openShop()">{{ t('home.shop.more') }}</a>
      </div>
      <div v-rv class="lh-tabs" data-rv>
        <button
          v-for="tab in TABS"
          :key="tab"
          class="ui-chip"
          :aria-pressed="String(active === tab)"
          @click="select(tab)"
        >
          {{ tabLabels[tab] }}
        </button>
      </div>
      <div ref="grid" v-rv class="lh-shop" data-rv>
        <a
          v-for="(item, index) in items[active]"
          :key="`${active}-${item.id}`"
          class="ui-panel lh-item"
          href="#"
          :data-tip="t('home.shop.see_on_website')"
          :style="{ animationDelay: `${index * 40}ms` }"
          @click.prevent="openShop(item.id)"
        >
          <i v-if="active === 'newest' && index < 2" class="lh-tag">{{ t('home.shop.tag_new') }}</i>
          <i v-if="active === 'sales'" class="lh-tag">{{ t('home.shop.tag_sale') }}</i>
          <img :src="item.img_url" alt="" />
          <b>{{ item.name }}</b>
          <span v-if="active === 'sales'"
            ><s>{{ formatNumber(item.real_price, locale) }}</s
            >{{ formatNumber(item.promo_price, locale) }}</span
          >
          <span v-else>{{ formatNumber(item.real_price, locale) }}</span>
        </a>
        <div v-if="loaded[active] && !items[active].length" class="ui-empty">
          <p>{{ emptyLabels[active] }}</p>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchBestSellers, fetchNewestItems, fetchSaleItems } from '../../js/arfforniaApi'
import { currentEnvironment } from '../../js/environment'
import { formatNumber } from '../../js/format'

const ITEM_COUNT = 5
const TABS = ['newest', 'sales', 'best']
const FETCHERS = { newest: fetchNewestItems, sales: fetchSaleItems, best: fetchBestSellers }

const { t, locale } = useI18n()
const tabLabels = computed(() => ({
  newest: t('home.shop.tabs.newest'),
  sales: t('home.shop.tabs.sales'),
  best: t('home.shop.tabs.best')
}))
const emptyLabels = computed(() => ({
  newest: t('home.shop.empty.newest'),
  sales: t('home.shop.empty.sales'),
  best: t('home.shop.empty.best')
}))
const active = ref('newest')
const grid = ref(null)
const items = reactive({ newest: [], sales: [], best: [] })
const loaded = reactive({ newest: false, sales: false, best: false })

function openShop(id) {
  const base = `${currentEnvironment().website}/shop`
  window.api.openWebsite(id ? `${base}/${encodeURIComponent(id)}` : base)
}

async function select(tab) {
  active.value = tab
  grid.value.classList.remove('swap')
  await nextTick()
  void grid.value.offsetWidth
  grid.value.classList.add('swap')
}

onMounted(() => {
  for (const tab of TABS) {
    FETCHERS[tab](ITEM_COUNT)
      .then((data) => {
        items[tab] = (Array.isArray(data) ? data : [])
          .filter((item) => item && item.id != null && typeof item.name === 'string')
          .slice(0, ITEM_COUNT)
      })
      .catch((error) => window.api.logger('warn', `Shop ${tab} unavailable: ${error}`))
      .finally(() => (loaded[tab] = true))
  }
})
</script>
