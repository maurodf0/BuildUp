<script setup lang="ts">
defineProps<{ compact?: boolean }>()
</script>

<template>
  <span class="inline-flex items-center gap-2.5 font-bold text-lg tracking-tight">
    <svg viewBox="0 0 24 24" class="size-6" fill="currentColor" aria-hidden="true">
      <rect x="2" y="4" width="20" height="4" rx="2" /><rect x="2" y="10" width="14" height="4" rx="2" /><rect x="2" y="16" width="8" height="4" rx="2" />
    </svg>
    <span :class="{ 'max-xl:hidden': compact }">BUILDUP</span>
  </span>
</template>
