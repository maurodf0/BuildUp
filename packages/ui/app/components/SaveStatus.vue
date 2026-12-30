<script setup lang="ts">
/** Sempre testo e icona: lo stato non dipende mai dal solo colore. */
const props = defineProps<{ state: 'saved' | 'saving' | 'error', label: string, /** Su un campo colorato: tutto bianco. */ onTone?: boolean }>()
const icon = computed(() => ({ saved: 'i-lucide-check', saving: 'i-lucide-loader-circle', error: 'i-lucide-triangle-alert' })[props.state])
</script>

<template>
  <p role="status" class="flex items-center gap-1.5 text-sm" :class="onTone ? ['text-white', state === 'error' && 'font-semibold'] : state === 'error' ? 'text-error font-medium' : 'text-muted'">
    <UIcon :name="icon" :class="['size-4 shrink-0', { 'animate-spin': state === 'saving', 'text-(--done)': state === 'saved' && !onTone }]" />
    {{ label }}
  </p>
</template>
