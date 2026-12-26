<script setup lang="ts">
/** La pila di un solo esercizio: un segmento per serie, acceso quando è registrata. */
defineProps<{ sets: number, done: number }>()
</script>

<template>
  <span class="size-12 shrink-0 rounded-2xl bg-(--selected) px-3 flex flex-col-reverse justify-center" :class="sets > 5 ? 'gap-0.5' : 'gap-1'" aria-hidden="true">
    <span v-for="i in Math.min(sets, 10)" :key="i" class="w-full rounded-full bg-(--ui-primary)" :class="[sets > 5 ? 'h-0.75' : 'h-1.25', { 'opacity-45': i > done }]" />
  </span>
</template>
