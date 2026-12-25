<script setup lang="ts">
definePageMeta({ layout: 'plain' })
const { t } = useI18n()
const { message } = useErrors()
// Il codice sta dopo il cancelletto: non arriva nei log del server né ai siti collegati.
const code = useRoute().hash.slice(1).toUpperCase()
const { data, error, status } = useAsyncData('invite', () => $fetch<{ coach: string, client: string }>('/api/v1/invites/lookup', { method: 'POST', body: { code } }))
const shown = code.length === 10 ? `${code.slice(0, 5)}-${code.slice(5)}` : code
</script>

<template>
  <div>
    <template v-if="data">
      <h1 class="text-3xl font-bold tracking-tight text-highlighted">{{ t('invite.title', { coach: data.coach }) }}</h1>
      <p class="mt-3 text-muted text-pretty">{{ t('invite.text') }}</p>
      <p class="mt-7 text-sm text-muted">{{ t('invite.code') }}</p>
      <p class="num text-4xl font-bold tracking-wider text-(--selected-text) select-all" data-testid="invite-code">{{ shown }}</p>
      <UButton class="mt-7" size="lg" block :to="`buildup://invito/${code}`" external>{{ t('invite.open') }}</UButton>
      <p class="mt-4 text-sm text-muted text-pretty">{{ t('invite.manual') }}</p>
    </template>
    <template v-else-if="error">
      <h1 class="text-3xl font-bold tracking-tight text-highlighted">{{ t('invite.badTitle') }}</h1>
      <p role="alert" class="mt-3 text-muted">{{ message(error) }}</p>
    </template>
    <USkeleton v-else-if="status === 'pending'" class="h-48" />
  </div>
</template>
