<script setup lang="ts">
/** Caricamento ed errore, uguali ovunque. Se ci sono già dati si continua a mostrarli. */
defineProps<{ pending: boolean, error: unknown, hasData: boolean }>()
defineEmits<{ retry: [] }>()
const { message } = useErrors()
</script>

<template>
  <slot v-if="hasData" />
  <div v-else-if="error" role="alert" class="py-16 max-w-md">
    <p class="font-semibold text-highlighted">{{ message(error) }}</p>
    <UButton class="mt-4" variant="soft" icon="i-lucide-rotate-ccw" @click="$emit('retry')">{{ $t('action.retry') }}</UButton>
  </div>
  <div v-else-if="pending" class="py-4 space-y-3" role="status" :aria-label="$t('state.loading')">
    <USkeleton v-for="i in 6" :key="i" class="h-11 rounded-lg" :style="{ opacity: 1 - i * 0.13 }" />
  </div>
</template>
