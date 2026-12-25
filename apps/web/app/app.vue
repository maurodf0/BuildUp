<script setup lang="ts">
const { t } = useI18n()
</script>

<template>
  <UApp :toaster="{ position: 'bottom-center' }">
    <a href="#contenuto" class="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:top-3 focus:left-3 focus:px-4 focus:py-2 focus:rounded-full focus:bg-elevated focus:text-highlighted">{{ t('nav.skip') }}</a>
    <NuxtLoadingIndicator color="var(--tone-glow)" :height="2" />
    <NuxtLayout><NuxtPage /></NuxtLayout>
  </UApp>
</template>
