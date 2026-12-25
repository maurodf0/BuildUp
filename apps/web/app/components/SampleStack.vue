<script setup lang="ts">
// La pila di un giorno vero dei modelli di partenza: sei esercizi, le prime serie già fatte.
const rows = [[4, 6], [4, 8], [3, 8], [3, 10], [3, 10], [3, 15]] as const
const day = { blocks: rows.map(([sets, max], i) => ({ id: String(i), restSeconds: 90, slots: [{ id: String(i), exerciseId: '', sets, target: { min: max, max }, alternatives: [] }] })) }
</script>

<template>
  <WorkoutStack :day="day" :done="{ 0: 4, 1: 4, 2: 1 }" />
</template>
