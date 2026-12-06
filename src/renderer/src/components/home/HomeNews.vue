<template>
  <section class="ui-sec lh-sec">
    <div class="ui-wrap">
      <div v-rv class="ui-sec-h" data-rv>
        <div>
          <div class="ui-eyebrow">{{ t('home.news.eyebrow') }}</div>
          <h2 class="ui-h2">{{ t('home.news.title') }}</h2>
        </div>
        <a class="ui-more" href="#" @click.prevent="openSite('/news')">{{ t('home.news.more') }}</a>
      </div>
      <div v-if="news.length" class="home-news" :class="{ 'home-news--single': news.length === 1 }">
        <a
          v-for="(post, index) in news"
          :key="post.id ?? post.url"
          v-rv
          class="ui-panel home-post"
          :class="index === 0 ? 'home-post--big' : 'home-post--small'"
          :href="post.url"
          data-rv="post"
          @click.prevent="open(post.url)"
        >
          <div
            class="home-post__img"
            :style="{ backgroundImage: cssImageUrl(post.image_url) }"
          ></div>
          <div class="home-post__body">
            <div class="home-post__meta">
              <time :datetime="post.published_at">{{
                formatShortDate(post.published_at, locale)
              }}</time>
            </div>
            <h3 class="ui-h3">{{ post.title }}</h3>
            <p>{{ post.excerpt }}</p>
          </div>
        </a>
      </div>
      <div v-else-if="loaded" v-rv class="ui-panel ui-empty" data-rv>
        <span class="ui-hex"><img src="@res/img/icon/lantern/lantern_lit.png" alt="" /></span>
        <p>{{ t('home.news.empty') }}</p>
      </div>
    </div>
  </section>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchLatestNews } from '../../js/arfforniaApi'
import { currentEnvironment } from '../../js/environment'
import { cssImageUrl, formatShortDate } from '../../js/format'

const NEWS_COUNT = 3

const { t, locale } = useI18n()
const news = ref([])
const loaded = ref(false)

const open = (url) => window.api.openWebsite(url)
const openSite = (path) => open(`${currentEnvironment().website}${path}`)

onMounted(async () => {
  try {
    news.value = (await fetchLatestNews(NEWS_COUNT)).slice(0, NEWS_COUNT)
  } catch (error) {
    window.api.logger('warn', `News unavailable: ${error}`)
  } finally {
    loaded.value = true
  }
})
</script>
