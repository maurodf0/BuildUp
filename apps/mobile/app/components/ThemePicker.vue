<script setup lang="ts">
const { t } = useI18n()
const colorMode = useColorMode()
</script>

<template>
  <div role="group" :aria-label="t('profile.look')" class="flex p-1 rounded-full bg-muted">
    <button v-for="mode in ['system', 'light', 'dark'] as const" :key="mode" type="button" :aria-pressed="colorMode.preference === mode" class="flex-1 h-12 rounded-full font-semibold" :class="colorMode.preference === mode ? 'tone-button text-white' : 'text-toned'" @click="colorMode.preference = mode">{{ t(`profile.${mode}`) }}</button>
  </div>
</template>
