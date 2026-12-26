<script setup lang="ts">
/** Risposta da 1 a 10 come dieci segmenti: lo stesso segno delle serie. */
defineProps<{ value: number }>()
</script>

<template>
  <span class="flex gap-1" aria-hidden="true"><span v-for="i in 10" :key="i" class="h-2 flex-1 rounded-full" :class="i <= value ? 'bg-(--ui-primary)' : 'bg-accented'" /></span>
</template>
