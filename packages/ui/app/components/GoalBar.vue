<script setup lang="ts">
import { goalShare } from '@buildup/shared'
import type { GoalView } from '@buildup/shared'

/** Dalla partenza al traguardo. La tacca è dove si dovrebbe essere oggi; le cifre stanno scritte accanto. */
const props = defineProps<{ goal: GoalView }>()
const share = computed(() => props.goal.state === 'reached' ? 1 : goalShare(props.goal, props.goal.current))
const mark = computed(() => props.goal.expected !== null && (props.goal.state === 'ok' || props.goal.state === 'behind') ? goalShare(props.goal, props.goal.expected) : undefined)
</script>

<template>
  <div class="relative py-1.5" aria-hidden="true">
    <div class="h-2.5 rounded-full bg-accented overflow-hidden"><div class="h-full rounded-full transition-[width] duration-150" :class="goal.state === 'reached' ? 'bg-(--done)' : 'tone-button'" :style="{ width: `${share * 100}%` }" /></div>
    <span v-if="mark !== undefined" class="absolute inset-y-0 w-1 -ml-0.5 rounded-full bg-(--ui-text-highlighted) ring-2 ring-(--ui-bg)" :style="{ left: `${mark * 100}%` }" />
  </div>
</template>
