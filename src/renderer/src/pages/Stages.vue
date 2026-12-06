<template>
  <div class="ui-wrap lp">
    <div class="ui-sec-h" data-open>
      <div>
        <div class="ui-eyebrow">{{ t('stages.eyebrow') }}</div>
        <h2 class="ui-h2">{{ t('stages.title') }}</h2>
      </div>
    </div>
    <div class="ui-empty" data-open>
      <span class="ui-hex"><img src="@res/img/icon/stages/stages-tree.svg" alt="" /></span>
      <p>{{ t('stages.soon') }}</p>
    </div>
  </div>
</template>

<script setup>
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
</script>
