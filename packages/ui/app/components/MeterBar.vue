<script setup lang="ts">
/** Una barra sola: quanto è fatto sul totale. Le cifre stanno sempre accanto, quindi a voce non serve. */
const props = defineProps<{ value: number, total: number }>()
const share = computed(() => props.total > 0 ? Math.min(100, Math.max(0, props.value / props.total * 100)) : 0)
</script>

<template>
  <span class="block h-2 overflow-hidden rounded-full bg-current/25" aria-hidden="true"><span class="block h-full rounded-full bg-current transition-[width] duration-150" :style="{ width: `${share}%` }" /></span>
</template>
