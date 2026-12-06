<template>
  <div class="ui-wrap lp lsh">
    <div class="ui-sec-h" data-open>
      <div>
        <div class="ui-eyebrow">{{ t('shaders.eyebrow') }}</div>
        <h2 class="ui-h2 page-title">{{ t('shaders.title') }}</h2>
        <p class="lsh-sub subtitle">{{ t('shaders.subtitle') }}</p>
      </div>
      <button
        v-if="activeTab === 'installed'"
        class="ui-btn ui-btn--ghost ui-btn--sm"
        @click="openFolder"
      >
        {{ t('shaders.open_folder') }}
      </button>
    </div>

    <div class="lsh-bar" data-open>
      <div class="lp-chips" role="group" :aria-label="t('shaders.tabs.label')">
        <button
          class="ui-chip"
          :aria-pressed="String(activeTab === 'featured')"
          @click="activeTab = 'featured'"
        >
          {{ t('shaders.tabs.featured') }}
        </button>
        <button
          class="ui-chip"
          :aria-pressed="String(activeTab === 'catalog')"
          @click="switchTab('catalog')"
        >
          {{ t('shaders.tabs.catalog') }}
        </button>
        <button
          class="ui-chip"
          :aria-pressed="String(activeTab === 'installed')"
          @click="activeTab = 'installed'"
        >
          {{ t('shaders.tabs.installed') }}
          <i>{{ shaderStore.installedShaders.length }}</i>
        </button>
      </div>

      <div v-if="activeTab === 'catalog'" class="lsh-search">
        <select
          v-model="selectedSort"
          class="lp-select lsh-sort"
          :aria-label="t('shaders.sort_label')"
          @change="onSortChange"
        >
          <option value="downloads">{{ t('shaders.sort_downloads') }}</option>
          <option value="follows">{{ t('shaders.sort_follows') }}</option>
          <option value="updated">{{ t('shaders.sort_updated') }}</option>
        </select>
        <input
          v-model="searchQuery"
          class="ui-input lsh-input"
          type="search"
          :aria-label="t('shaders.search_btn')"
          :placeholder="t('shaders.search_placeholder')"
          @keydown.enter="performSearch(1)"
        />
      </div>
    </div>

    <div v-if="activeTab === 'featured'" :key="'featured'" class="lsh-grid">
      <ShaderCard
        v-for="(shader, index) in shaderStore.featuredShaders"
        :key="shader.id"
        :style="{ animationDelay: `${Math.min(index, 9) * 40}ms` }"
        :title="shader.title"
        :description="shader.customDescription || shader.description"
        :image-url="shader.icon_url"
        :badge="shader.badge"
        :categories="shader.categories"
        :is-installed="isInstalled(shader)"
        :is-active="isActive(shader)"
        :has-update="!!shaderStore.availableUpdates[shader.slug]"
        :download-progress="getDownloadProgress(shader)"
        @open-modal="openShaderModal(shader)"
        @install="shaderStore.installShader(shader)"
        @activate="activateShaderProject(shader)"
        @deactivate="shaderStore.setActiveShader('OFF')"
        @update="shaderStore.updateShader(shader.slug)"
      />
      <div
        v-if="!shaderStore.featuredShaders.length && !shaderStore.isLoadingFeatured"
        class="ui-empty lsh-empty"
      >
        <span class="ui-hex"><img :src="shaderIcon" alt="" /></span>
        <p>{{ t('shaders.featured_empty') }}</p>
      </div>
    </div>

    <template v-else-if="activeTab === 'catalog'">
      <div class="lsh-grid">
        <ShaderCard
          v-for="(shader, index) in shaderStore.catalogShaders"
          :key="shader.project_id"
          :style="{ animationDelay: `${Math.min(index, 9) * 40}ms` }"
          :title="shader.title"
          :description="shader.description"
          :image-url="shader.icon_url"
          :is-installed="isInstalled(shader)"
          :is-active="isActive(shader)"
          :download-progress="getDownloadProgress(shader)"
          @open-modal="openShaderModal(shader)"
          @install="shaderStore.installShader(shader)"
          @activate="activateShaderProject(shader)"
          @deactivate="shaderStore.setActiveShader('OFF')"
        />
        <div
          v-if="!shaderStore.catalogShaders.length && !shaderStore.isSearching"
          class="ui-empty lsh-empty"
        >
          <span class="ui-hex"><img :src="shaderIcon" alt="" /></span>
          <p>{{ t('shaders.catalog_empty') }}</p>
        </div>
      </div>

      <div v-if="shaderStore.catalogTotalHits > 0" class="lsh-pages">
        <button
          class="ui-btn ui-btn--ghost ui-btn--sm"
          :disabled="shaderStore.catalogPage <= 1"
          @click="changePage(shaderStore.catalogPage - 1)"
        >
          {{ t('shaders.prev_page') }}
        </button>
        <span>{{
          t('shaders.page_indicator', {
            current: shaderStore.catalogPage,
            total: shaderStore.totalPages
          })
        }}</span>
        <button
          class="ui-btn ui-btn--ghost ui-btn--sm"
          :disabled="shaderStore.catalogPage >= shaderStore.totalPages"
          @click="changePage(shaderStore.catalogPage + 1)"
        >
          {{ t('shaders.next_page') }}
        </button>
      </div>
    </template>

    <template v-else-if="activeTab === 'installed'">
      <div v-if="shaderStore.installedShaders.length === 0" class="ui-empty lsh-empty">
        <span class="ui-hex"><img :src="shaderIcon" alt="" /></span>
        <p>{{ t('shaders.no_installed') }}</p>
        <button class="ui-btn ui-btn--primary ui-btn--sm" @click="activeTab = 'featured'">
          {{ t('shaders.browse') }}
        </button>
      </div>

      <div v-else class="lsh-grid">
        <ShaderCard
          v-for="fileName in shaderStore.installedShaders"
          :key="fileName"
          :title="getShaderTitle(fileName)"
          :description="getShaderDescription(fileName)"
          :image-url="getShaderIcon(fileName)"
          :is-installed="true"
          :is-active="shaderStore.activeShader === fileName"
          :has-update="!!shaderStore.availableUpdates[fileName]"
          @open-modal="openInstalledShaderModal(fileName)"
          @activate="shaderStore.setActiveShader(fileName)"
          @deactivate="shaderStore.setActiveShader('OFF')"
          @delete="shaderStore.deleteShader(fileName)"
          @update="shaderStore.updateShader(fileName)"
        />
      </div>
    </template>

    <ShaderModal
      :is-open="isModalOpen"
      :shader="selectedShader"
      :is-installed="isInstalled(selectedShader)"
      :is-active="isActive(selectedShader)"
      :download-progress="getDownloadProgress(selectedShader)"
      @close="isModalOpen = false"
      @install="shaderStore.installShader(selectedShader)"
      @activate="activateShaderProject(selectedShader)"
      @deactivate="shaderStore.setActiveShader('OFF')"
      @delete="deleteShaderProject(selectedShader)"
    />
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useShaderStore } from '../stores/shaderStore'
import { useUserStore } from '../stores/userStore'
import ShaderCard from '../components/ShaderCard.vue'
import ShaderModal from '../components/ShaderModal.vue'
import shaderIcon from '@res/img/icon/shader/shader.png'

const { t } = useI18n()
const shaderStore = useShaderStore()
const userStore = useUserStore()

const activeTab = ref('featured')
const searchQuery = ref('')
const selectedSort = ref('downloads')
const isModalOpen = ref(false)
const selectedShader = ref({})
let searchDebounceTimeout = null

onMounted(async () => {
  await shaderStore.init()
  await shaderStore.loadFeaturedShaders()
})

// Debounced Live Search when user types in input
watch(searchQuery, () => {
  if (activeTab.value !== 'catalog') return
  clearTimeout(searchDebounceTimeout)
  searchDebounceTimeout = setTimeout(() => {
    performSearch(1)
  }, 400)
})

watch(
  () => userStore.selectedLang,
  async () => {
    await shaderStore.loadFeaturedShaders()
  }
)

const switchTab = (tab) => {
  activeTab.value = tab
  if (tab === 'catalog' && shaderStore.catalogShaders.length === 0) {
    performSearch(1)
  }
}

const performSearch = (page = 1) =>
  shaderStore.searchCatalog(searchQuery.value, page, selectedSort.value)

const onSortChange = () => performSearch(1)

const changePage = (newPage) => {
  if (newPage >= 1 && newPage <= shaderStore.totalPages) {
    performSearch(newPage)
    document.querySelector('.lf-scroll')?.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

const openFolder = () => window.api.openShaderpacksFolder()

const normalize = (str) => (str || '').toLowerCase().replace(/[^a-z0-9]/g, '')

const getShaderTitle = (fileName) => {
  if (!fileName || fileName === 'OFF') return ''
  const meta = shaderStore.installedMetadata[fileName]
  if (meta?.title) return meta.title

  let name = fileName.replace(/\.zip$/i, '')
  name = name.replace(/[-_](r|v)?\d+(\.\d+)*.*/i, '')
  name = name.replace(/[-_]/g, ' ')
  name = name.replace(/([a-z])([A-Z])/g, '$1 $2')
  return name.trim()
}

const getShaderDescription = (fileName) => {
  const meta = shaderStore.installedMetadata[fileName]
  return meta?.description || t('shaders.installed_description', { file: fileName })
}

const getShaderIcon = (fileName) => {
  const meta = shaderStore.installedMetadata[fileName]
  return meta?.icon_url || ''
}

const isInstalled = (shader) => {
  if (!shader) return false
  if (typeof shader === 'string') return shaderStore.installedShaders.includes(shader)

  const slugNorm = normalize(shader.slug)
  const titleNorm = normalize(shader.title)

  return shaderStore.installedShaders.some((file) => {
    const fileNorm = normalize(file)
    return (slugNorm && fileNorm.includes(slugNorm)) || (titleNorm && fileNorm.includes(titleNorm))
  })
}

const isActive = (shader) => {
  if (!shader || shaderStore.activeShader === 'OFF') return false
  if (typeof shader === 'string') return shaderStore.activeShader === shader

  const slugNorm = normalize(shader.slug)
  const titleNorm = normalize(shader.title)
  const activeNorm = normalize(shaderStore.activeShader)

  return (
    (slugNorm && activeNorm.includes(slugNorm)) || (titleNorm && activeNorm.includes(titleNorm))
  )
}

const getDownloadProgress = (shader) => {
  if (!shader?.slug) return undefined
  const matchingKey = Object.keys(shaderStore.downloadProgress).find((file) =>
    normalize(file).includes(normalize(shader.slug))
  )
  return matchingKey ? shaderStore.downloadProgress[matchingKey] : undefined
}

const openShaderModal = (shader) => {
  selectedShader.value = shader
  isModalOpen.value = true
}

const openInstalledShaderModal = async (fileName) => {
  let meta = await shaderStore.resolveShaderMetadata(fileName)
  if (meta) {
    selectedShader.value = meta
  } else {
    selectedShader.value = {
      id: fileName,
      slug: fileName,
      title: getShaderTitle(fileName),
      description: getShaderDescription(fileName),
      icon_url: getShaderIcon(fileName)
    }
  }
  isModalOpen.value = true
}

const activateShaderProject = (shader) => {
  const slugNorm = normalize(shader.slug)
  const titleNorm = normalize(shader.title)

  const file = shaderStore.installedShaders.find((f) => {
    const fNorm = normalize(f)
    return (slugNorm && fNorm.includes(slugNorm)) || (titleNorm && fNorm.includes(titleNorm))
  })

  if (file) shaderStore.setActiveShader(file)
}

const deleteShaderProject = (shader) => {
  const slugNorm = normalize(shader.slug)
  const titleNorm = normalize(shader.title)

  const file = shaderStore.installedShaders.find((f) => {
    const fNorm = normalize(f)
    return (slugNorm && fNorm.includes(slugNorm)) || (titleNorm && fNorm.includes(titleNorm))
  })

  if (file) shaderStore.deleteShader(file)
}
</script>
