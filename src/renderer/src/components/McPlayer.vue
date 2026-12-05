<template>
  <span
    class="ui-mc"
    :class="[
      pose === 'body' ? 'ui-mc--body' : 'ui-mc--head',
      { 'is-legacy': traits?.legacy, 'is-slim': traits?.slim, 'is-nohat': traits && !traits.hat }
    ]"
    :style="{ '--skin': `url('${texture}')`, ...(px ? { '--px': `${px}px` } : {}) }"
    aria-hidden="true"
  >
    <span class="ui-mc__rig">
      <template v-for="part in parts" :key="part">
        <span :class="`ui-mc__box ui-mc__box--${part}`"
          ><i class="ui-mc__f"></i><i class="ui-mc__k"></i><i class="ui-mc__r"></i
          ><i class="ui-mc__l"></i><i class="ui-mc__t"></i><i class="ui-mc__b"></i></span
        ><span :class="`ui-mc__box ui-mc__box--${part} is-outer`"
          ><i class="ui-mc__f"></i><i class="ui-mc__k"></i><i class="ui-mc__r"></i
          ><i class="ui-mc__l"></i><i class="ui-mc__t"></i><i class="ui-mc__b"></i
        ></span>
      </template>
    </span>
  </span>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { FALLBACK_SKIN, readSkinTraits, skinUrl } from '../js/mcSkin'

const props = defineProps({
  uuid: { type: String, default: null },
  name: { type: String, default: 'MHF_Steve' },
  pose: { type: String, default: 'head' },
  px: { type: Number, default: 0 }
})

const parts = computed(() =>
  props.pose === 'body' ? ['head', 'body', 'rarm', 'larm', 'rleg', 'lleg'] : ['head']
)
const texture = ref(skinUrl(props.uuid, props.name))
const traits = ref(null)

watch(
  () => skinUrl(props.uuid, props.name),
  async (url) => {
    texture.value = url
    traits.value = null
    const read = await readSkinTraits(url)
    if (url !== skinUrl(props.uuid, props.name)) return
    if (read) traits.value = read
    else texture.value = FALLBACK_SKIN
  },
  { immediate: true }
)
</script>
