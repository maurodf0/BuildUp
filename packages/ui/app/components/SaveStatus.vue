<script setup lang="ts">
/** Sempre testo e icona: lo stato non dipende mai dal solo colore. */
const props = defineProps<{ state: 'saved' | 'saving' | 'error', label: string }>()
const icon = computed(() => ({ saved: 'i-lucide-check', saving: 'i-lucide-loader-circle', error: 'i-lucide-triangle-alert' })[props.state])
</script>

<template>
  <p role="status" class="flex items-center gap-1.5 text-sm" :class="state === 'error' ? 'text-error font-medium' : 'text-muted'">
    <UIcon :name="icon" :class="['size-4 shrink-0', { 'animate-spin': state === 'saving', 'text-(--done)': state === 'saved' }]" />
    {{ label }}
  </p>
</template>
