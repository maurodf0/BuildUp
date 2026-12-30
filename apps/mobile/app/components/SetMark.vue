<script setup lang="ts">
/** Posizione nella scheda; durante l'allenamento, a che punto è l'esercizio. */
defineProps<{ place: number, sets: number, done: number }>()
</script>

<template>
  <span class="num grid size-12 shrink-0 place-items-center rounded-full text-lg font-bold" :class="done >= sets ? 'bg-(--tone) text-white' : 'bg-(--selected) text-(--selected-text)'">
    <UIcon v-if="done >= sets" name="i-lucide-check" class="size-6" :aria-label="$t('today.exerciseDone')" role="img" />
    <template v-else>{{ done ? `${done}/${sets}` : place }}</template>
  </span>
</template>
