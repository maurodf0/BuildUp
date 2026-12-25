<script setup lang="ts">
const props = defineProps<{ id: string, name: string }>()
const initials = computed(() => props.name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join(''))
</script>

<template>
  <span :data-tone="toneOf(id)" aria-hidden="true" class="tone-button text-white size-9 shrink-0 rounded-full grid place-items-center text-[0.8125rem] font-semibold">{{ initials }}</span>
</template>
