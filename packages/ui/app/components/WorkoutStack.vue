<script setup lang="ts">
import type { Day } from '@buildup/shared'

/**
 * La "copertina" dell'allenamento, disegnata dai suoi dati: una barra per esercizio, un segmento per serie,
 * lungo quanto le ripetizioni previste. I segmenti si accendono quando la serie è registrata.
 */
const props = defineProps<{ day: Pick<Day, 'blocks'>, done: Record<string, number>, small?: boolean, /** Tutta accesa: rappresenta la scheda, non un allenamento. */ lit?: boolean }>()
const rows = computed(() => {
  const slots = props.day.blocks.flatMap(b => b.slots)
  // Oltre le 30 "ripetizioni" si tratta di secondi: si riportano alla stessa scala.
  const size = (max: number) => max > 30 ? max / 4 : max
  const longest = Math.max(1, ...slots.map(s => s.sets * size(s.target.max)))
  return slots.map(s => ({ id: s.id, sets: s.sets, width: s.sets * size(s.target.max) / longest * 100, done: props.done[s.id] ?? 0 }))
})
</script>

<template>
  <div :class="small ? 'space-y-0.5' : 'space-y-1.5'" aria-hidden="true">
    <div v-for="row in rows" :key="row.id" :class="small ? 'gap-0.5' : 'gap-1'" class="flex" :style="{ width: `${row.width}%` }">
      <span v-for="i in row.sets" :key="i" class="flex-1 rounded-full bg-current transition-opacity duration-150" :class="[small ? 'h-1' : 'h-2.5', { 'opacity-30': !lit && i > row.done }]" />
    </div>
  </div>
</template>
