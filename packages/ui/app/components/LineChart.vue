<script setup lang="ts">
import { splitOddWeights } from '@buildup/shared'
import { useElementSize } from '@vueuse/core'

/** Andamento di una misura sola nel tempo. Tabella equivalente per chi non vede il grafico. */
const props = defineProps<{ points: { at: number, value: number }[], label: string, unit: string, date: (at: number) => string, decimal: (value: string) => string, /** Estremi fissi, per le scale da 1 a 10. */ domain?: [number, number], legend?: string, /** Solo per il peso: i valori impossibili escono dalla linea e si elencano qui sotto. */ odd?: (values: string) => string }>()
const split = computed(() => props.odd ? splitOddWeights(props.points) : { points: props.points, odd: [] })
const kept = computed(() => split.value.points)
const svg = useTemplateRef<SVGSVGElement>('svg')
const { width } = useElementSize(svg)
// Il disegno segue la larghezza reale: il testo degli assi non rimpicciolisce sul telefono.
const W = computed(() => Math.max(240, width.value || 640))
const H = 200
const PAD = { left: 44, right: 16, top: 14, bottom: 26 }
const scale = computed(() => {
  const values = kept.value.map(p => p.value)
  const low = Math.min(...values)
  const high = Math.max(...values)
  const raw = Math.max((high - low) / 3, high * 0.01, 0.5)
  const base = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map(m => m * base).find(s => s >= raw)!
  const from = Math.floor(low / step) * step
  const ticks = [from]
  if (props.domain) ticks.splice(0, 1, props.domain[0], (props.domain[0] + props.domain[1]) / 2, props.domain[1])
  while (ticks.at(-1)! < high || ticks.length < 3) ticks.push(Number((ticks.at(-1)! + step).toFixed(4)))
  const first = kept.value[0]!.at
  const span = kept.value.at(-1)!.at - first
  return {
    ticks,
    x: (at: number) => PAD.left + (span ? (at - first) / span : 0.5) * (W.value - PAD.left - PAD.right),
    y: (v: number) => H - PAD.bottom - (v - ticks[0]!) / (ticks.at(-1)! - ticks[0]!) * (H - PAD.top - PAD.bottom),
  }
})
const dots = computed(() => kept.value.map(p => ({ ...p, x: scale.value.x(p.at), y: scale.value.y(p.value) })))
const line = computed(() => dots.value.map((d, i) => `${i ? 'L' : 'M'}${d.x.toFixed(1)} ${d.y.toFixed(1)}`).join(''))
const active = ref<number>()
const id = useId()
const shown = computed(() => dots.value[active.value ?? dots.value.length - 1]!)
function track(e: PointerEvent) {
  const box = (e.currentTarget as SVGElement).getBoundingClientRect()
  const x = (e.clientX - box.left) / box.width * W.value
  active.value = dots.value.reduce((best, d, i) => Math.abs(d.x - x) < Math.abs(dots.value[best]!.x - x) ? i : best, 0)
}
const text = (v: number) => `${props.decimal(String(Math.round(v * 100) / 100))} ${props.unit}`.trim()
</script>

<template>
  <figure class="relative">
    <figcaption class="flex items-baseline justify-between gap-3 mb-1">
      <span class="font-medium text-highlighted">{{ label }}</span>
      <span class="num shrink-0 whitespace-nowrap text-sm text-muted"><strong class="text-highlighted text-base">{{ text(shown.value) }}</strong> {{ date(shown.at) }}</span>
    </figcaption>
    <svg ref="svg" :viewBox="`0 0 ${W} ${H}`" class="w-full h-50 touch-pan-y overflow-visible" aria-hidden="true" @pointermove="track" @pointerleave="active = undefined">
      <defs><linearGradient :id="id" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--tone-glow)" stop-opacity=".35" /><stop offset="1" stop-color="var(--tone-glow)" stop-opacity="0" /></linearGradient></defs>
      <g v-for="v in scale.ticks" :key="v">
        <line :x1="PAD.left" :x2="W - PAD.right" :y1="scale.y(v)" :y2="scale.y(v)" stroke="var(--ui-border)" />
        <text :x="PAD.left - 8" :y="scale.y(v) + 4" text-anchor="end" class="num text-[12px]" fill="var(--ui-text-muted)">{{ decimal(String(v)) }}</text>
      </g>
      <path v-if="dots.length > 1" :d="`${line}L${dots.at(-1)!.x} ${H - PAD.bottom}L${dots[0]!.x} ${H - PAD.bottom}Z`" :fill="`url(#${id})`" />
      <path :d="line" fill="none" stroke="var(--ui-primary)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
      <line v-if="active !== undefined" :x1="shown.x" :x2="shown.x" :y1="PAD.top" :y2="H - PAD.bottom" stroke="var(--ui-border-accented)" />
      <circle :cx="shown.x" :cy="shown.y" r="5" fill="var(--ui-primary)" stroke="var(--ui-bg)" stroke-width="2" />
      <text :x="PAD.left" :y="H - 6" class="text-[12px]" fill="var(--ui-text-muted)">{{ date(kept[0]!.at) }}</text>
      <text v-if="kept.length > 1" :x="W - PAD.right" :y="H - 6" text-anchor="end" class="text-[12px]" fill="var(--ui-text-muted)">{{ date(kept.at(-1)!.at) }}</text>
    </svg>
    <!-- Una tabella ignora l'altezza di sr-only: senza il contenitore allungherebbe la pagina di una riga per valore. -->
    <div class="sr-only"><table><caption>{{ label }}</caption><tbody><tr v-for="p in props.points" :key="p.at"><th scope="row">{{ date(p.at) }}</th><td>{{ text(p.value) }}</td></tr></tbody></table></div>
    <p v-if="odd && split.odd.length" class="num mt-2 text-sm text-toned">{{ odd(split.odd.map(p => `${text(p.value)} (${date(p.at)})`).join(', ')) }}</p>
  </figure>
</template>
