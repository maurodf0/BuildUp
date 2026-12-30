<script setup lang="ts">
/** Primo caricamento, errore e dati non aggiornati, uguali in ogni schermata del coach. */
defineProps<{ source: CoachSource }>()
const { t } = useI18n()
const format = useFormat()
</script>

<template>
  <div v-if="source.error" role="alert" class="mb-5 flex items-start gap-3 rounded-2xl bg-muted p-4">
    <UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-5 shrink-0 text-error" />
    <div class="flex-1"><p class="font-medium text-highlighted text-pretty">{{ source.error }}</p><p v-if="source.at" class="num text-sm text-toned">{{ t('coach.asOf', { when: format.moment(source.at) }) }}</p></div>
    <UButton size="lg" variant="soft" class="min-h-12" :loading="source.loading" :label="t('coach.retry')" @click="source.refresh()" />
  </div>
  <slot v-if="source.data" />
  <div v-else-if="!source.error" class="space-y-4" aria-busy="true"><p class="sr-only">{{ t('coach.loading') }}</p><div v-for="i in 5" :key="i" class="h-14 rounded-2xl bg-muted" /></div>
</template>
