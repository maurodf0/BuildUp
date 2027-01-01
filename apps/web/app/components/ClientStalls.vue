<script setup lang="ts">
import type { StallChoice } from '@buildup/shared'

/** Carichi che non salgono da un mese, con una proposta. Si pubblica con un tocco, e l'app si aggiorna. */
const props = defineProps<{ clientId: string, stalls: ClientStall[] }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { decimal, number, set } = useWhen()
const { exercises } = useExercises()
const toast = useToast()
type Choice = Exclude<StallChoice, 'variant'>
const text = (s: ClientStall, c: Choice) => { const p = s.previews[c]; return t(`stall.to.${c}`, { kg: decimal(p.load!), reps: p.target ? `${p.target.min}-${p.target.max}` : '' }) }
/** La proposta per prima, poi le altre. */
const options = (s: ClientStall) => (['deload', 'reps', 'raise'] as const).filter(c => c !== s.advice)
const why = (s: ClientStall) => s.rir === null ? t('stall.why.unknown') : t(`stall.why.${s.advice}`, { n: number(s.rir) })
const swapping = ref<string>()
const busy = ref<string>()
async function choose(s: ClientStall, choice: StallChoice | 'keep', variantId?: string) {
  busy.value = s.exerciseId + choice
  const ok = await attempt(() => $fetch(`/api/v1/clients/${props.clientId}/stalls` as string, { method: 'POST', body: { exerciseId: s.exerciseId, choice, variantId } }))
  if (ok && choice !== 'keep') toast.add({ title: t('stall.done'), icon: 'i-lucide-check', duration: 3000 })
  if (ok) { swapping.value = undefined; clearNuxtData('today'); emit('changed') }
  busy.value = undefined
}
</script>

<template>
  <section aria-labelledby="stalls">
    <h2 id="stalls" class="text-lg font-semibold text-highlighted">{{ t('stall.title', { n: stalls.length }, stalls.length) }}</h2>
    <p class="text-toned max-w-prose">{{ t('stall.text') }}</p>
    <ul class="mt-3">
      <li v-for="s in stalls" :key="s.exerciseId" class="border-t border-default py-4">
        <div class="grid gap-x-8 gap-y-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <div><h3 class="font-semibold text-highlighted">{{ s.exercise }}</h3><p class="num text-toned text-pretty">{{ t('stall.since', { set: set(s.best), n: s.weeks }, s.weeks) }} {{ why(s) }}</p></div>
          <div class="flex flex-wrap gap-1.5">
            <UButton :loading="busy === s.exerciseId + s.advice" :disabled="!!busy" @click="choose(s, s.advice)">{{ text(s, s.advice) }}</UButton>
            <UButton v-for="c in options(s)" :key="c" variant="outline" :loading="busy === s.exerciseId + c" :disabled="!!busy" @click="choose(s, c)">{{ text(s, c) }}</UButton>
            <UButton variant="outline" icon="i-lucide-replace" :aria-expanded="swapping === s.exerciseId" :disabled="!!busy" @click="swapping = swapping === s.exerciseId ? undefined : s.exerciseId">{{ t('stall.swap') }}</UButton>
            <UButton variant="ghost" color="neutral" :loading="busy === `${s.exerciseId}keep`" :disabled="!!busy" :aria-label="t('stall.keepOf', { name: s.exercise })" @click="choose(s, 'keep')">{{ t('stall.keep') }}</UButton>
          </div>
        </div>
        <div v-if="swapping === s.exerciseId" class="mt-3 max-w-md"><ExerciseInput autofocus :exercises="exercises.filter(e => e.measure === 'reps' && e.id !== s.exerciseId)" :label="t('stall.swapWith', { name: s.exercise })" :placeholder="t('stall.swapWith', { name: s.exercise })" @pick="e => choose(s, 'variant', e.id)" @cancel="swapping = undefined" /></div>
      </li>
    </ul>
  </section>
</template>
