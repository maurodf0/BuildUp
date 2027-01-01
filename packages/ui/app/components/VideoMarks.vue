<script setup lang="ts">
import { angleOf } from '@buildup/shared'
import type { Shape } from '@buildup/shared'

/** Segni sopra il fotogramma. Un bordo scuro sotto ogni linea la rende leggibile su qualsiasi immagine. */
const props = defineProps<{ shapes: Shape[], /** Altezza diviso larghezza. */ ratio: number, pending?: Shape['points'], cursor?: Shape['points'][number] }>()
const SIZE = 1000
const xy = ([x, y]: Shape['points'][number]) => `${x * SIZE},${y * SIZE}`
const path = (points: Shape['points']) => points.map(xy).join(' ')
const radius = ([a, b]: Shape['points']) => Math.hypot(b![0] - a![0], b![1] - a![1]) * SIZE
/** La misura sta dentro l'angolo, lontano dalle linee. */
function labelAt([a, b, c]: Shape['points']): [number, number] {
  const unit = (p: Shape['points'][number]) => { const d = Math.hypot(p[0] - b![0], p[1] - b![1]) || 1; return [(p[0] - b![0]) / d, (p[1] - b![1]) / d] as const }
  const [u, v] = [unit(a!), unit(c!)]
  const length = Math.hypot(u[0] + v[0], u[1] + v[1])
  const [dx, dy] = length < 0.2 ? [-u[1], u[0]] : [(u[0] + v[0]) / length, (u[1] + v[1]) / length]
  return [Math.min(930, Math.max(70, b![0] * SIZE + dx * 120)), Math.min(props.ratio * SIZE - 30, Math.max(50, b![1] * SIZE + dy * 120))]
}
</script>

<template>
  <svg class="absolute inset-0 size-full" :viewBox="`0 0 ${SIZE} ${ratio * SIZE}`" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <g v-for="(s, i) in shapes" :key="i">
      <template v-for="ink in (['under', 'over'] as const)" :key="ink">
        <circle v-if="s.kind === 'circle'" :class="ink" :cx="s.points[0]![0] * SIZE" :cy="s.points[0]![1] * SIZE" :r="radius(s.points)" vector-effect="non-scaling-stroke" />
        <polyline v-else :class="ink" :points="path(s.points)" vector-effect="non-scaling-stroke" />
      </template>
      <text v-if="s.kind === 'angle'" :x="labelAt(s.points)[0]" :y="labelAt(s.points)[1]" text-anchor="middle" dominant-baseline="middle">{{ angleOf(s.points) }}°</text>
    </g>
    <template v-if="pending?.length">
      <polyline v-if="pending.length > 1" class="over" :points="path(pending)" stroke-dasharray="6 6" vector-effect="non-scaling-stroke" />
      <circle v-for="(p, i) in pending" :key="i" class="dot" :cx="p[0] * SIZE" :cy="p[1] * SIZE" r="14" />
    </template>
    <g v-if="cursor"><path v-for="ink in (['under', 'over'] as const)" :key="ink" :class="ink" :d="`M${cursor[0] * SIZE - 40},${cursor[1] * SIZE}h80M${cursor[0] * SIZE},${cursor[1] * SIZE - 40}v80`" vector-effect="non-scaling-stroke" /></g>
  </svg>
</template>

<style scoped>
.under { stroke: rgb(0 0 0 / 0.65); stroke-width: 7px; }
.over { stroke: #ffe14d; stroke-width: 3px; }
.dot { fill: #ffe14d; stroke: rgb(0 0 0 / 0.65); stroke-width: 4; }
text { font-size: 58px; font-weight: 700; fill: #ffe14d; stroke: rgb(0 0 0 / 0.75); stroke-width: 12; paint-order: stroke; }
</style>
