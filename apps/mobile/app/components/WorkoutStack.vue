<script setup lang="ts">
import type { Day } from '@buildup/shared'

/**
 * La "copertina" dell'allenamento, disegnata dai suoi dati: una barra per esercizio, un segmento per serie,
 * lungo quanto le ripetizioni previste. I segmenti si accendono quando la serie è registrata.
 */
const props = defineProps<{ day: Day, done: Record<string, number> }>()
const rows = computed(() => {
  const slots = props.day.blocks.flatMap(b => b.slots)
  // Oltre le 30 "ripetizioni" si tratta di secondi: si riportano alla stessa scala.
  const size = (max: number) => max > 30 ? max / 4 : max
  const longest = Math.max(...slots.map(s => s.sets * size(s.target.max)))
  return slots.map(s => ({ id: s.id, sets: s.sets, width: s.sets * size(s.target.max) / longest * 100, done: props.done[s.id] ?? 0 }))
})
</script>

<template>
  <div class="space-y-1.5" aria-hidden="true">
    <div v-for="row in rows" :key="row.id" class="flex gap-1" :style="{ width: `${row.width}%` }">
      <span v-for="i in row.sets" :key="i" class="h-2.5 flex-1 rounded-full transition-colors duration-150" :class="i <= row.done ? 'bg-white' : 'bg-white/30'" />
    </div>
  </div>
</template>
