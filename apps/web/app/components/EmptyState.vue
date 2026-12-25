<script setup lang="ts">
defineProps<{ title: string, text?: string }>()
</script>

<template>
  <div class="py-10 max-w-md">
    <p class="font-semibold text-highlighted">{{ title }}</p>
    <p v-if="text" class="mt-1 text-muted text-pretty">{{ text }}</p>
    <div v-if="$slots.default" class="mt-4 flex flex-wrap gap-2"><slot /></div>
  </div>
</template>
