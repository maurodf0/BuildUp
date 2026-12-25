<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <header class="flex flex-wrap items-center justify-between gap-3 pt-7 pb-5">
    <h1 class="text-2xl font-bold tracking-tight text-highlighted">{{ title }}</h1>
    <div class="flex flex-wrap items-center gap-2"><slot /></div>
  </header>
</template>
