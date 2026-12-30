<script setup lang="ts">
import { formatClock, parseDecimal, parseLoad, parseRest, stepDecimal } from '@buildup/shared'
import type { Exercise, Slot, SlotPatch } from '@buildup/shared'

/** Tutto su un esercizio della scheda, propria o di un cliente. Ogni modifica valida si salva subito. */
const props = defineProps<{ slotData: Slot, exercise: Exercise, rest: number, joined: boolean, first: boolean, /** I giri e le pause li decide il blocco a tempo. */ timed?: boolean, coach?: boolean }>()
const emit = defineEmits<{ close: [], patch: [patch: SlotPatch], rest: [seconds: number], move: [direction: 1 | -1], join: [value: boolean], remove: [], swap: [] }>()
const { t } = useI18n()
const format = useFormat()
const text = reactive({ sets: String(props.slotData.sets), min: String(props.slotData.target.min), max: String(props.slotData.target.max), load: props.slotData.percent ? format.number(props.slotData.percent) : props.slotData.load ? format.decimal(props.slotData.load) : '',
  note: props.slotData.note ?? '', rest: formatClock(props.rest) })
const wrong = reactive<Record<string, string | undefined>>({})
const whole = (v: string, max: number) => /^\d{1,4}$/.test(v.trim()) && Number(v) >= 1 && Number(v) <= max ? Number(v) : undefined

function type(field: keyof typeof text, value: string) {
  text[field] = value
  wrong[field] = undefined
  if (field === 'sets') {
    const sets = whole(value, 20)
    if (sets) emit('patch', { sets })
    else wrong.sets = t('error.amount')
  }
  else if (field === 'note') emit('patch', { note: value.trim() || undefined })
  else if (field === 'load' && props.slotData.percent) {
    // I chili di una percentuale li calcola il server alla pubblicazione.
    const parsed = parseLoad(`${value}%`)
    if (parsed?.percent) emit('patch', parsed)
    else wrong.load = t('error.amount')
  }
  else if (field === 'load') {
    const parsed = parseDecimal(value)
    if (!value.trim()) emit('patch', { load: undefined })
    else if (parsed.ok) emit('patch', { load: parsed.value })
    else wrong.load = t(`error.${parsed.reason}`)
  }
  else if (field === 'rest') {
    const seconds = parseRest(value)
    if (seconds === null) wrong.rest = t('error.amount')
    else emit('rest', seconds)
  }
  else {
    const [min, max] = [whole(text.min, 9999), whole(text.max, 9999)]
    if (!min || !max || min > max) wrong[field] = t('error.amount')
    else {
      wrong.min = wrong.max = undefined
      emit('patch', { target: { min, max } })
    }
  }
}
const seconds = computed(() => props.exercise.measure === 'seconds')
function step(field: keyof typeof text, direction: 1 | -1) {
  if (field === 'load' && props.slotData.percent) return type('load', format.number(Math.min(120, Math.max(20, props.slotData.percent + direction * 2.5))))
  if (field === 'load') {
    const now = parseDecimal(text.load)
    return type('load', format.decimal(stepDecimal(now.ok ? now.value : '0', props.exercise.step, direction)))
  }
  if (field === 'rest') return type('rest', formatClock(Math.min(900, Math.max(0, props.rest + direction * 15))))
  const by = field !== 'sets' && seconds.value ? 5 : 1
  const next = String(Math.max(1, (Number.parseInt(text[field]) || 0) + direction * by))
  // Gli estremi si spingono a vicenda: "da 10 a 8" non può capitare con i pulsanti.
  if (field === 'min' && Number(next) > Number(text.max)) text.max = next
  if (field === 'max' && Number(next) < Number(text.min)) text.min = next
  type(field, next)
}
const fields = computed(() => [
  { key: 'min' as const, label: t(seconds.value ? 'plan.minSeconds' : 'plan.min') }, { key: 'max' as const, label: t(seconds.value ? 'plan.maxSeconds' : 'plan.max') },
])
</script>

<template>
  <USlideover :open="true" side="bottom" :title="exercise.name" @update:open="v => { if (!v) emit('close') }">
    <template #body>
      <div class="space-y-4">
        <StepperField v-if="!timed" :model-value="text.sets" :label="t('plan.sets')" inputmode="numeric" :error="wrong.sets" :decrease="t('field.amountLess')" :increase="t('field.amountMore')" @update:model-value="type('sets', $event)" @step="step('sets', $event)" />
        <fieldset>
          <legend class="mb-1 font-medium text-highlighted">{{ t(seconds ? 'field.seconds' : 'field.reps') }}</legend>
          <div class="grid grid-cols-2 gap-3 max-[349px]:grid-cols-1"><StepperField v-for="f in fields" :key="f.key" :model-value="text[f.key]" :label="f.label" inputmode="numeric" :error="wrong[f.key]" :decrease="t('field.amountLess')" :increase="t('field.amountMore')" @update:model-value="type(f.key, $event)" @step="step(f.key, $event)" /></div>
        </fieldset>
        <StepperField v-if="exercise.loaded && !slotData.test" :model-value="text.load" :label="t(slotData.percent ? 'plan.percent' : 'plan.load')" inputmode="decimal" :error="wrong.load" :decrease="t('field.weightLess', { n: format.decimal(exercise.step) })" :increase="t('field.weightMore', { n: format.decimal(exercise.step) })" @update:model-value="type('load', $event)" @step="step('load', $event)" />
        <StepperField v-if="!timed" :model-value="text.rest" :label="t('plan.rest')" inputmode="numeric" :error="wrong.rest" :decrease="t('field.amountLess')" :increase="t('field.amountMore')" @update:model-value="type('rest', $event)" @step="step('rest', $event)" />
        <label v-if="coach" class="block"><span class="block mb-1 font-medium text-highlighted">{{ t('plan.note') }}</span><textarea :value="text.note" rows="2" maxlength="1000" class="w-full rounded-2xl bg-muted p-4 text-lg text-highlighted focus:outline-2 outline-primary resize-none" @change="type('note', ($event.target as HTMLTextAreaElement).value)" /></label>
        <UButton v-if="coach" size="xl" block variant="soft" icon="i-lucide-repeat-2" :label="t('coach.swap')" @click="emit('swap')" />
        <label v-if="!timed && (!first || joined)" class="flex items-center justify-between gap-4 min-h-14"><span class="text-lg font-medium text-highlighted">{{ t('plan.join') }}</span><USwitch size="xl" :model-value="joined" class="p-3 -mr-3" @update:model-value="emit('join', $event)" /></label>
        <div class="grid grid-cols-3 gap-2">
          <button v-for="a in [{ key: 'up', icon: 'i-lucide-arrow-up', run: () => emit('move', -1) }, { key: 'down', icon: 'i-lucide-arrow-down', run: () => emit('move', 1) }, { key: 'remove', icon: 'i-lucide-trash-2', run: () => emit('remove') }]" :key="a.key" type="button" class="h-16 flex flex-col items-center justify-center gap-0.5 rounded-2xl bg-muted text-sm font-medium text-highlighted active:bg-accented" @click="a.run"><UIcon :name="a.icon" class="size-5 text-(--selected-text)" />{{ t(`plan.${a.key}`) }}</button>
        </div>
      </div>
    </template>
    <template #footer><UButton size="xl" block :label="t('plan.done')" @click="emit('close')" /></template>
  </USlideover>
</template>
