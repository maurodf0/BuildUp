<script setup lang="ts">
definePageMeta({ layout: 'plain' })
const { t } = useI18n()
const { refresh } = useMe()
const ok = await $fetch('/api/auth/verify-email', { query: { token: useRoute().hash.slice(1) } }).then(() => true, () => false)
await refresh().catch(() => undefined)
</script>

<template>
  <div>
    <h1 class="text-3xl font-bold tracking-tight text-highlighted">{{ t('access.verifyTitle') }}</h1>
    <p :role="ok ? 'status' : 'alert'" class="mt-3 mb-7 text-lg text-pretty">{{ t(ok ? 'access.verifyDone' : 'access.verifyBad') }}</p>
    <UButton size="lg" block to="/">{{ t('access.continue') }}</UButton>
  </div>
</template>
