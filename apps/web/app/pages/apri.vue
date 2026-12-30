<script setup lang="ts">
/** Arrivo dagli avvisi via email: apre l'app, senza sapere chi è la persona. */
definePageMeta({ layout: 'plain' })
const { t } = useI18n()
</script>

<template>
  <div>
    <h1 class="text-3xl font-bold tracking-tight text-highlighted">{{ t('openApp.title') }}</h1>
    <p class="mt-3 text-muted text-pretty">{{ t('openApp.text') }}</p>
    <UButton class="mt-7" size="lg" block to="buildup://apri" external>{{ t('invite.open') }}</UButton>
  </div>
</template>
