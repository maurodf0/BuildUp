<script setup lang="ts">
import { datedPhases, newId, PHASE_KINDS, phaseOn } from '@buildup/shared'
import type { Phase, PhaseKind, PhasePlan } from '@buildup/shared'
import { useDebounceFn } from '@vueuse/core'

/** Il percorso a colpo d'occhio: fasi in fila, larghe quanto durano. Il cliente vede solo quella in corso. */
const props = defineProps<{ plan: PhasePlan | null }>()
const emit = defineEmits<{ save: [plan: PhasePlan | null] }>()
const { t } = useI18n()
const { shortDate } = useWhen()
const plan = ref<PhasePlan | null>(props.plan)
const editing = ref(false)
const push = useDebounceFn(() => emit('save', plan.value), 500)
const set = (next: PhasePlan | null) => { plan.value = next; void push() }
const phase = (kind: PhaseKind, weeks: number): Phase => ({ id: newId(), kind, weeks, note: '' })
const monday = () => { const d = new Date(); d.setDate(d.getDate() + (8 - d.getDay()) % 7); return isoDay(d) }
const PRESETS: Record<string, [PhaseKind, number][]> = {
  12: [['volume', 5], ['deload', 1], ['intensity', 4], ['deload', 1], ['test', 1]],
  16: [['base', 4], ['volume', 4], ['deload', 1], ['intensity', 5], ['deload', 1], ['test', 1]],
}
const begin = (weeks: string) => { set({ startsOn: monday(), phases: PRESETS[weeks]!.map(([k, w]) => phase(k, w)) }); editing.value = true }
const update = (id: string, patch: Partial<Phase>) => set({ ...plan.value!, phases: plan.value!.phases.map(p => p.id === id ? { ...p, ...patch } : p) })
const drop = (id: string) => { const phases = plan.value!.phases.filter(p => p.id !== id); set(phases.length ? { ...plan.value!, phases } : null) }
function move(index: number, by: 1 | -1) {
  const phases = [...plan.value!.phases]
  const [item] = phases.splice(index, 1)
  phases.splice(index + by, 0, item!)
  set({ ...plan.value!, phases })
}
const dated = computed(() => plan.value ? datedPhases(plan.value) : [])
const total = computed(() => dated.value.reduce((n, p) => n + p.weeks, 0))
const now = computed(() => phaseOn(plan.value, isoDay()))
/** Dove siamo oggi, da 0 a 1. */
const mark = computed(() => {
  const at = plan.value ? (Date.parse(isoDay()) - Date.parse(plan.value.startsOn)) / 86_400_000 / 7 / total.value : -1
  return at >= 0 && at <= 1 ? at : undefined
})
const fill: Record<PhaseKind, string> = { base: 'bg-(--ui-primary)/35', volume: 'bg-(--ui-primary)/65', intensity: 'bg-(--ui-primary)', deload: 'bg-accented', test: 'bg-(--ui-text-highlighted)' }
</script>

<template>
  <section aria-labelledby="phases">
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
      <h2 id="phases" class="text-lg font-semibold text-highlighted">{{ t('phases.title') }}</h2>
      <UButton v-if="plan" variant="ghost" size="sm" :aria-expanded="editing" @click="editing = !editing">{{ t(editing ? 'phases.close' : 'phases.edit') }}</UButton>
    </div>
    <template v-if="!plan">
      <p class="text-toned max-w-prose text-pretty">{{ t('phases.empty') }}</p>
      <div class="mt-3 flex flex-wrap gap-2"><UButton v-for="w in ['12', '16']" :key="w" variant="soft" @click="begin(w)">{{ t('phases.preset', { n: w }) }}</UButton></div>
    </template>
    <template v-else>
      <p class="num text-toned">{{ now ? t('phases.now', { name: t(`phase.${now.phase.kind}`), n: now.week, total: now.phase.weeks }) : t(plan.startsOn > isoDay() ? 'phases.soon' : 'phases.over', { date: shortDate(plan.startsOn) }) }}</p>
      <div class="relative mt-4 pt-1" aria-hidden="true">
        <div class="flex gap-0.5">
          <div v-for="p in dated" :key="p.id" class="min-w-0" :style="{ flexGrow: p.weeks, flexBasis: 0 }">
            <span class="block h-9 first:rounded-l-xl last:rounded-r-xl rounded-md" :class="fill[p.kind]" /><span class="mt-1.5 max-sm:hidden block truncate text-sm font-medium text-highlighted">{{ t(`phase.${p.kind}`) }}</span><span class="num max-sm:hidden block truncate text-xs text-muted">{{ shortDate(p.startsOn) }}</span>
          </div>
        </div>
        <span v-if="mark !== undefined" class="absolute top-0 h-11 w-1 -ml-0.5 rounded-full bg-(--ui-text-highlighted) ring-2 ring-(--ui-bg)" :style="{ left: `${mark * 100}%` }" />
      </div>
      <ol class="num mt-3 text-toned sm:sr-only"><li v-for="p in dated" :key="p.id">{{ t('phases.item', { name: t(`phase.${p.kind}`), n: p.weeks, from: shortDate(p.startsOn), to: shortDate(p.endsOn) }) }}</li></ol>
      <div v-if="editing" class="mt-6">
        <UFormField :label="t('phases.startsOn')" class="max-w-52"><UInput :model-value="plan.startsOn" type="date" class="w-full" @update:model-value="v => v && set({ ...plan!, startsOn: String(v) })" /></UFormField>
        <ol class="mt-4">
          <li v-for="(p, i) in plan.phases" :key="p.id" class="flex flex-wrap items-center gap-2 border-t border-default py-2.5">
            <USelect :model-value="p.kind" :items="PHASE_KINDS.map(k => ({ value: k, label: t(`phase.${k}`) }))" :aria-label="t('phases.kind', { n: i + 1 })" class="w-40 max-sm:flex-1" @update:model-value="v => update(p.id, { kind: v })" />
            <USelect :model-value="p.weeks" :items="Array.from({ length: 16 }, (_, n) => ({ value: n + 1, label: t('phases.weeks', { n: n + 1 }, n + 1) }))" :aria-label="t('phases.length', { n: i + 1 })" class="num w-36 max-sm:flex-1" @update:model-value="v => update(p.id, { weeks: v })" />
            <UInput :model-value="p.note" maxlength="300" :placeholder="t('phases.note')" :aria-label="t('phases.noteFor', { n: i + 1 })" class="flex-1 min-w-48" @change="update(p.id, { note: ($event.target as HTMLInputElement).value })" />
            <span class="flex"><UButton variant="ghost" color="neutral" icon="i-lucide-arrow-up" :disabled="i === 0" :aria-label="t('action.moveUp')" @click="move(i, -1)" /><UButton variant="ghost" color="neutral" icon="i-lucide-arrow-down" :disabled="i === plan.phases.length - 1" :aria-label="t('action.moveDown')" @click="move(i, 1)" /><UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" :aria-label="t('phases.remove', { n: i + 1 })" @click="drop(p.id)" /></span>
          </li>
        </ol>
        <UButton v-if="plan.phases.length < 16 && total < 52" variant="soft" icon="i-lucide-plus" class="mt-2" @click="set({ ...plan, phases: [...plan.phases, phase('volume', Math.min(4, 52 - total))] })">{{ t('phases.add') }}</UButton>
        <p v-if="total > 52" role="alert" class="mt-2 text-error">{{ t('phases.tooLong') }}</p>
      </div>
    </template>
  </section>
</template>
