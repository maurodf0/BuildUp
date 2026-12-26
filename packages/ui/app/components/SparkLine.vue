<script setup lang="ts">
/** Direzione di una misura in poco spazio. Il valore e la differenza vanno scritti accanto. */
const props = defineProps<{ values: number[] }>()
const W = 88
const H = 32
const dots = computed(() => {
  const low = Math.min(...props.values)
  const span = Math.max(...props.values) - low
  return props.values.map((v, i) => ({ x: 4 + (props.values.length > 1 ? i / (props.values.length - 1) : 1) * (W - 8), y: span ? H - 5 - (v - low) / span * (H - 10) : H / 2 }))
})
</script>

<template>
  <svg :viewBox="`0 0 ${W} ${H}`" class="w-22 h-8 overflow-visible" aria-hidden="true">
    <polyline v-if="dots.length > 1" :points="dots.map(d => `${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(' ')" fill="none" stroke="var(--ui-primary)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
    <circle :cx="dots.at(-1)!.x" :cy="dots.at(-1)!.y" r="4" fill="var(--ui-primary)" stroke="var(--ui-bg)" stroke-width="2" />
  </svg>
</template>
