<script setup lang="ts">
import { bestEstimate, higherEstimate } from '@buildup/shared'

/** Massimali scritti dal coach o misurati con un test: da qui nascono i carichi in percentuale. */
const props = defineProps<{ data: ClientDetail }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { decimal, date } = useWhen()
const { exercises } = useExercises()
const open = ref(false)
const recent = computed(() => Map.groupBy(props.data.sessions.filter(s => s.startedAt > Date.now() - 56 * 86_400_000).flatMap(s => s.sets), s => s.exerciseId))
const estimate = (id: string) => { const best = bestEstimate(recent.value.get(id) ?? []); return best === undefined ? undefined : String(best) }
const higher = (id: string, max: string) => higherEstimate(max, recent.value.get(id) ?? [])
const rows = computed(() => {
  const known = props.data.maxes.map(m => ({ id: m.exerciseId, name: m.name, value: m.weightKg, estimate: estimate(m.exerciseId) }))
  // Chi non ha ancora massimali parte dagli esercizi che fa più spesso.
  const often = [...recent.value].filter(([id, sets]) => !known.some(k => k.id === id) && sets.some(s => s.weightKg !== null)).sort((a, b) => b[1].length - a[1].length).slice(0, 4)
    .map(([id]) => ({ id, name: exercises.value.find(e => e.id === id)?.name ?? id, estimate: estimate(id) })).filter(r => r.estimate)
  return [...known, ...often]
})
const remove = (id: string) => attempt(async () => { await $fetch(`/api/v1/clients/${props.data.id}/maxes/${id}` as string, { method: 'DELETE' }); emit('changed') })
</script>

<template>
  <section class="max-w-3xl">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div><h2 class="text-lg font-semibold text-highlighted">{{ t('max.title') }}</h2><p class="text-toned max-w-prose">{{ t('max.text') }}</p></div>
      <UButton variant="soft" icon="i-lucide-pencil" @click="open = true">{{ t(data.maxes.length ? 'max.edit' : 'max.write') }}</UButton>
    </div>
    <ul v-if="data.maxes.length" class="mt-3">
      <li v-for="m in data.maxes" :key="m.exerciseId" class="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-default py-2.5">
        <span class="flex-1 min-w-44"><span class="block font-medium text-highlighted">{{ m.name }}</span><span class="block text-sm text-muted">{{ t(`max.source.${m.source}`) }}, {{ date(`${m.measuredOn}T12:00`) }}</span>
          <span v-if="higher(m.exerciseId, m.weightKg)" class="num mt-0.5 flex items-start gap-1.5 text-sm font-medium text-highlighted"><UIcon name="i-lucide-trending-up" class="mt-0.5 size-4 shrink-0" />{{ t('max.higher', { kg: decimal(higher(m.exerciseId, m.weightKg)!) }) }}</span></span>
        <span class="num text-right"><strong class="block text-lg font-bold text-highlighted">{{ decimal(m.weightKg) }} kg</strong><span v-if="m.previous" class="block text-sm text-muted">{{ t('max.before', { kg: decimal(m.previous) }) }}</span></span>
        <UButton variant="ghost" color="neutral" icon="i-lucide-x" :aria-label="t('max.remove', { name: m.name })" @click="remove(m.exerciseId)" />
      </li>
    </ul>
    <MaxDialog v-model:open="open" :client-id="data.id" :client-name="data.name" :rows="rows" :exercises="exercises" @saved="emit('changed')" />
  </section>
</template>
