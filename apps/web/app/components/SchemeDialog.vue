<script setup lang="ts">
import { applyScheme, schemeFits, SCHEMES } from '@buildup/shared'
import type { Days, SchemeKind, SchemeWeek } from '@buildup/shared'

/** Da una settimana a un ciclo intero. Il coach ritocca i numeri prima di creare. */
const props = defineProps<{ days: Days, week: number, byId: Map<string, LibraryExercise> }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ done: [days: Days, weeks: number] }>()
const { t } = useI18n()
const { number } = useWhen()
const kinds = Object.keys(SCHEMES) as SchemeKind[]
const kind = ref<SchemeKind>('linear')
const steps = ref<SchemeWeek[]>([])
watch(kind, (k) => { steps.value = SCHEMES[k].map(s => ({ ...s })) }, { immediate: true })
const days = computed(() => props.days.filter(d => d.week === props.week))
const lifts = computed(() => days.value.map(d => ({ id: d.id, name: d.name, slots: d.blocks.filter(b => !b.timer).flatMap(b => b.slots).filter(s => !s.test && props.byId.get(s.exerciseId)?.loaded !== false) })).filter(d => d.slots.length))
/** Di solito il ciclo riguarda il primo esercizio di ogni giorno: gli altri restano come sono. */
const picked = ref(new Set<string>())
watch(open, (is) => {
  if (!is) return
  const already = lifts.value.flatMap(d => d.slots).filter(s => s.percent !== undefined).map(s => s.id)
  picked.value = new Set(already.length ? already : lifts.value.map(d => d.slots[0]!.id))
}, { immediate: true })
const toggle = (id: string) => { const next = new Set(picked.value); if (!next.delete(id)) next.add(id); picked.value = next }
const fits = computed(() => schemeFits(props.days, steps.value))
const inside = (v: number, min: number, max: number) => Number.isFinite(v) && v >= min && v <= max
const valid = computed(() => steps.value.every(s => inside(s.percent, 20, 120) && Number.isInteger(s.percent * 2) && inside(s.sets, 1, 20) && Number.isInteger(s.sets) && inside(s.reps, 1, 100) && Number.isInteger(s.reps)))
const top = computed(() => Math.max(...steps.value.map(s => s.percent || 0), 1))
function create() {
  emit('done', applyScheme(props.days, props.week, [...picked.value], steps.value), steps.value.length)
  open.value = false
}
const field = 'num h-10 w-full rounded-lg bg-muted text-center font-medium text-highlighted hover:bg-accented/60 aria-invalid:outline-2 aria-invalid:outline-error'
</script>

<template>
  <UModal v-model:open="open" :title="t('scheme.title')" :description="t('scheme.text', { n: week })" :ui="{ content: 'max-w-2xl' }">
    <template #body>
      <URadioGroup v-model="kind" :legend="t('scheme.which')" :items="kinds.map(k => ({ value: k, label: t(`scheme.kind.${k}.name`), description: t(`scheme.kind.${k}.text`) }))" />
      <table class="mt-6 w-full border-separate border-spacing-x-1.5 border-spacing-y-1">
        <thead><tr class="text-sm text-muted"><th scope="col" class="text-left font-medium">{{ t('editor.week') }}</th><th scope="col" class="font-medium">{{ t('scheme.percent') }}</th><th scope="col" class="font-medium">{{ t('editor.sets') }}</th><th scope="col" class="font-medium">{{ t('editor.reps') }}</th><th class="max-sm:hidden" /></tr></thead>
        <tbody>
          <tr v-for="(s, i) in steps" :key="i">
            <th scope="row" class="num w-20 text-left font-semibold text-highlighted">{{ week + i }}</th>
            <td class="w-20"><input v-model.number="s.percent" type="number" min="20" max="120" step="0.5" :aria-label="t('scheme.percentOf', { n: week + i })" :aria-invalid="!inside(s.percent, 20, 120)" :class="field"></td>
            <td class="w-20"><input v-model.number="s.sets" type="number" min="1" max="20" :aria-label="t('scheme.setsOf', { n: week + i })" :aria-invalid="!inside(s.sets, 1, 20)" :class="field"></td>
            <td class="w-20"><input v-model.number="s.reps" type="number" min="1" max="100" :aria-label="t('scheme.repsOf', { n: week + i })" :aria-invalid="!inside(s.reps, 1, 100)" :class="field"></td>
            <td aria-hidden="true" class="max-sm:hidden pl-3"><span class="block h-2.5 rounded-full bg-(--ui-primary)" :style="{ width: `${(s.percent || 0) / top * 100}%` }" /></td>
          </tr>
        </tbody>
      </table>
      <div class="mt-1 flex gap-2"><UButton size="sm" variant="ghost" icon="i-lucide-plus" class="-ml-2" :disabled="steps.length >= 16" @click="steps.push({ ...steps.at(-1)! })">{{ t('scheme.add') }}</UButton><UButton size="sm" variant="ghost" color="neutral" icon="i-lucide-minus" :disabled="steps.length < 2" @click="steps.pop()">{{ t('scheme.remove') }}</UButton></div>
      <fieldset class="mt-6">
        <legend class="font-medium text-highlighted">{{ t('scheme.lifts') }}</legend>
        <p class="text-sm text-muted">{{ t('scheme.liftsText') }}</p>
        <div v-for="d in lifts" :key="d.id" class="mt-3"><p class="text-sm font-medium text-toned">{{ d.name }}</p><UCheckbox v-for="s in d.slots" :key="s.id" :model-value="picked.has(s.id)" :label="byId.get(s.exerciseId)?.name" class="py-1.5" @update:model-value="toggle(s.id)" /></div>
        <p v-if="!lifts.length" class="mt-2 text-toned">{{ t('scheme.none') }}</p>
      </fieldset>
      <p v-if="!fits" role="alert" class="mt-4 text-error">{{ t('scheme.tooLong') }}</p>
    </template>
    <template #footer>
      <span class="num mr-auto text-sm text-toned">{{ t('scheme.peak', { n: number(top) }) }}</span>
      <UButton variant="ghost" color="neutral" @click="open = false">{{ t('action.cancel') }}</UButton><UButton :disabled="!picked.size || !valid || !fits" @click="create">{{ t('scheme.create', { n: steps.length }, steps.length) }}</UButton>
    </template>
  </UModal>
</template>
