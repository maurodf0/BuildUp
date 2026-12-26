<script setup lang="ts">
import { macros, macroShares } from '@buildup/shared'
import type { Macro } from '@buildup/shared'

/** Da dove arriva l'energia della giornata. I valori scritti accanto dicono le stesse cose: l'anello è solo la forma. */
const props = defineProps<{ grams: Record<Macro, number> }>()
const GAP = 1.6
const arcs = computed(() => {
  const shares = macroShares(props.grams)
  let from = 0
  return macros.filter(m => shares[m] > 0).map((m) => {
    const arc = { m, from: from + GAP / 2, length: Math.max(0.6, shares[m] - GAP) }
    from += shares[m]
    return arc
  })
})
</script>

<template>
  <div class="relative grid place-items-center aspect-square">
    <svg viewBox="0 0 120 120" class="absolute inset-0 size-full -rotate-90" aria-hidden="true">
      <circle v-if="!arcs.length" cx="60" cy="60" r="52" fill="none" stroke="var(--ui-bg-accented)" stroke-width="11" />
      <circle v-for="a in arcs" :key="a.m" cx="60" cy="60" r="52" fill="none" pathLength="100" :stroke="`var(--macro-${a.m})`" stroke-width="11" :stroke-dasharray="`${a.length} ${100 - a.length}`" :stroke-dashoffset="-a.from" class="transition-[stroke-dasharray,stroke-dashoffset] duration-150" />
    </svg>
    <div class="relative text-center"><slot /></div>
  </div>
</template>
