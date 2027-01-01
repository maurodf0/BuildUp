<script setup lang="ts">
import { carbCycle, carbsToFill, fitAverage, headline, LOW_KCAL, macroEnergy, macros, macroShares, MOMENTS, newId, nutritionTargetSchema, weekAverage, averageOf, lastDays } from '@buildup/shared'
import type { DayTarget, NutritionPlan, Supplement } from '@buildup/shared'

type Mode = NutritionPlan['mode']
const props = defineProps<{ data: ClientDetail }>()
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { date, decimal, number, shortDate, signed } = useWhen()
const target = computed(() => props.data.nutrition.find(n => n.until === null))

interface Form { mode: Mode, days: DayTarget[], week: string[], fiber: number | undefined, water: number | undefined, supplements: Supplement[], note: string }
function fresh(): Form {
  const now = target.value
  const base = now ?? { kcal: 2000, protein: 120, carbs: 230, fat: 67, note: '', plan: null }
  const plan = now?.plan
  const days = plan?.days ?? [{ id: 'base', name: t('nutrition.everyDay'), kcal: base.kcal, protein: base.protein, carbs: base.carbs, fat: base.fat }]
  return JSON.parse(JSON.stringify({ mode: plan?.mode ?? 'same', days, week: plan?.week ?? Array(7).fill(days[0]!.id), fiber: plan?.fiber, water: plan?.water, supplements: plan?.supplements ?? [], note: base.note })) as Form
}
const form = reactive(fresh())
const n = (v: unknown) => Number(v) || 0
const blank = (v: unknown) => v === '' || v === null || v === undefined ? undefined : Number(v)
const body = computed(() => {
  const plan = { mode: form.mode, days: form.days, ...form.mode === 'week' ? { week: form.week } : {}, fiber: blank(form.fiber), water: blank(form.water), supplements: form.supplements }
  const simple = form.mode === 'same' && plan.fiber === undefined && plan.water === undefined && !form.supplements.length
  const d = form.days[0]!
  return { ...headline(plan), ...form.mode === 'same' ? { kcal: d.kcal, protein: d.protein, carbs: d.carbs, fat: d.fat } : {}, note: form.note, plan: simple ? null : plan }
})
const parsed = computed(() => nutritionTargetSchema.safeParse(body.value))
const saved = computed(() => target.value && JSON.stringify(nutritionTargetSchema.parse(target.value)))
const changed = computed(() => !target.value || JSON.stringify(parsed.value.data) !== saved.value)

/* Giornate */
const modes: Mode[] = ['same', 'training', 'week']
type Numbers = Omit<DayTarget, 'id' | 'name'>
const print = () => JSON.stringify([form.days, form.week])
/** Da quali numeri è nata la forma attuale. Vale finché il coach non tocca nulla: poi conta la media della settimana. */
let origin: { base: Numbers, print: string } | undefined
/** Ciò che c'era in ogni modo, per ritrovarlo identico cambiando idea. */
let kept: Partial<Record<Mode, Pick<Form, 'days' | 'week'>>> = {}
const copy = (v: Pick<Form, 'days' | 'week'>) => JSON.parse(JSON.stringify(v)) as Pick<Form, 'days' | 'week'>
function reshape(mode: Mode, make: (base: Numbers) => Pick<Form, 'days' | 'week'>, restore = true) {
  const untouched = !origin || origin.print === print()
  const base = untouched && origin ? origin.base : average.value
  // Con dei numeri nuovi, quelli lasciati negli altri modi non valgono più.
  if (!untouched) kept = {}
  kept[form.mode] = copy({ days: form.days, week: form.week })
  Object.assign(form, copy((restore && kept[mode]) || make(base)), { mode })
  origin = { base, print: print() }
  shown.value = 0
}
function setMode(mode: Mode) {
  if (mode === form.mode) return
  const from = form.mode
  reshape(mode, (base) => {
    if (mode === 'same') return { days: [{ ...base, id: 'base', name: t('nutrition.everyDay') }], week: Array<string>(7).fill('base') }
    if (mode === 'training') {
      const less = Math.round(base.carbs * 0.3)
      return { days: [{ ...base, id: 'on', name: t('nutrition.on') }, { ...base, id: 'off', name: t('nutrition.off'), carbs: base.carbs - less, kcal: Math.max(800, base.kcal - less * 4) }], week: form.week }
    }
    const days = from === 'training' ? form.days : [{ ...form.days[0]!, name: t('nutrition.type', { n: 1 }) }]
    return { days, week: form.week.map((_, i) => days[i % days.length]!.id) }
  })
}
const cycle = () => reshape('week', (base) => {
  const { days, week } = carbCycle(base, [t('nutrition.high'), t('nutrition.medium'), t('nutrition.lowCarbs')])
  return { days, week: week! }
}, false)
const addDay = () => { form.days.push({ ...form.days.at(-1)!, id: newId(), name: t('nutrition.type', { n: form.days.length + 1 }) }) }
function removeDay(i: number) {
  const [gone] = form.days.splice(i, 1)
  form.week = form.week.map(id => id === gone!.id ? form.days[0]!.id : id)
  shown.value = 0
}
const trainings = ref(3)
const average = computed(() => weekAverage({ mode: form.mode, days: form.days.map(d => ({ ...d, kcal: n(d.kcal), protein: n(d.protein), carbs: n(d.carbs), fat: n(d.fat) })), week: form.week }, trainings.value))
const wanted = ref<number>()
function fit() {
  if (!wanted.value) return
  form.days = fitAverage({ mode: form.mode, days: form.days, week: form.week }, wanted.value, trainings.value).days
}
const gramsOf = (d: DayTarget) => ({ protein: n(d.protein), carbs: n(d.carbs), fat: n(d.fat) })
const gapOf = (d: DayTarget) => macroEnergy(gramsOf(d)) - n(d.kcal)
/** Le etichette arrotondano: fino al 3% i conti tornano. */
const isOff = (d: DayTarget) => Math.abs(gapOf(d)) > n(d.kcal) * 0.03
const weight = computed(() => measurePoints(props.data.measurements, 'weight'))
const perKilo = (g: number) => weight.value.length ? t('nutrition.perKilo', { n: decimal((g / weight.value.at(-1)!.value).toFixed(1)) }) : ''
const named = (label: string, d: DayTarget) => form.mode === 'same' ? label : `${label}, ${d.name}`
const low = computed(() => form.days.some(d => n(d.kcal) > 0 && n(d.kcal) < LOW_KCAL))

/* Integrazione */
const addSupplement = () => { form.supplements.push({ id: newId(), name: '', dose: '', when: 'any', days: 'all', note: '' }) }

const shown = ref(0)
const preview = computed(() => form.days[Math.min(shown.value, form.days.length - 1)]!)
const shares = computed(() => macroShares(gramsOf(preview.value)))
const busy = ref(false)
const removing = ref(false)
const path = `/api/v1/clients/${props.data.id}/nutrition`
async function save() {
  if (!parsed.value.success) return
  busy.value = true
  if (await attempt(() => $fetch(path as string, { method: 'PUT', body: parsed.value.data }))) emit('saved')
  busy.value = false
}
async function remove() {
  if (await attempt(() => $fetch(path as string, { method: 'DELETE' }))) emit('saved')
}
/** Calorie lette da Health Connect: bruciate in tutta la giornata, e mangiate se il cliente le segna in un'altra app. */
const energy = computed(() => (['eaten', 'burned'] as const).map(kind => ({ kind, days: lastDays(props.data.daily, kind, 28, isoDay()) })).filter(x => x.days.some(d => d.value !== null)).map(x => ({ ...x, average: averageOf(x.days)! })))
const past = computed(() => props.data.nutrition.filter(x => x.until !== null))
const heading = 'text-xl font-semibold tracking-tight text-highlighted'
</script>

<template>
  <div>
    <form class="grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-10 xl:grid-cols-[minmax(0,1fr)_17rem]" @submit.prevent="save">
      <div class="space-y-12 min-w-0">
        <section aria-labelledby="kcal">
          <h2 id="kcal" :class="heading">{{ t('nutrition.title') }}</h2>
          <p class="mt-1 text-toned max-w-prose">{{ t(target ? 'nutrition.text' : 'nutrition.emptyText') }}</p>
          <div class="mt-5 flex flex-wrap items-center gap-3">
            <div role="group" :aria-label="t('nutrition.mode.label')" class="inline-flex flex-wrap gap-1 p-1 rounded-3xl bg-muted">
              <button v-for="m in modes" :key="m" type="button" :aria-pressed="form.mode === m" class="min-h-10 px-4 rounded-full font-medium" :class="form.mode === m ? 'tone-button text-white' : 'text-toned hover:text-highlighted'" @click="setMode(m)">{{ t(`nutrition.mode.${m}`) }}</button>
            </div>
            <UButton variant="soft" icon="i-lucide-chart-column-decreasing" @click="cycle">{{ t('nutrition.cycle') }}</UButton>
          </div>

          <ol class="mt-7 space-y-8">
            <li v-for="(d, i) in form.days" :key="d.id" @focusin="shown = i">
              <div v-if="form.mode !== 'same'" class="mb-3 flex items-center gap-2">
                <UInput v-if="form.mode === 'week'" v-model="d.name" :aria-label="t('nutrition.typeName', { n: i + 1 })" required maxlength="40" class="w-56" :ui="{ base: 'font-semibold' }" />
                <h3 v-else class="text-lg font-semibold text-highlighted">{{ d.name }}</h3>
                <UButton v-if="form.mode === 'week' && form.days.length > 1" variant="ghost" color="neutral" icon="i-lucide-trash-2" :aria-label="t('nutrition.removeDay', { name: d.name })" @click="removeDay(i)" />
              </div>
              <div class="grid gap-4 grid-cols-2 lg:grid-cols-4 items-start">
                <UFormField :label="t('nutrition.kcal')"><UInput v-model.number="d.kcal" :aria-label="named(t('nutrition.kcal'), d)" type="number" inputmode="numeric" min="800" max="8000" step="1" required size="xl" class="w-full" :ui="{ base: 'num text-xl font-bold pe-14' }"><template #trailing><span class="text-muted">kcal</span></template></UInput></UFormField>
                <UFormField v-for="m in macros" :key="m" :help="perKilo(n(d[m]))">
                  <template #label><span class="inline-flex items-center gap-1.5"><span class="size-2.5 rounded-full" :style="{ background: `var(--macro-${m})` }" aria-hidden="true" />{{ t(`nutrition.macro.${m}`) }}</span></template>
                  <UInput v-model.number="d[m]" :aria-label="named(t(`nutrition.macro.${m}`), d)" type="number" inputmode="numeric" min="0" step="1" required size="xl" class="w-full" :ui="{ base: 'num text-xl font-semibold' }"><template #trailing><span class="text-muted">g</span></template></UInput>
                </UFormField>
              </div>
              <p role="status" class="num mt-2 flex flex-wrap items-center gap-x-4 gap-y-2" :class="isOff(d) ? 'text-highlighted font-medium' : 'text-sm text-muted'">
                {{ isOff(d) ? t('nutrition.gap', { energy: number(macroEnergy(gramsOf(d))), gap: signed(gapOf(d)) }) : t('nutrition.fits', { energy: number(macroEnergy(gramsOf(d))) }) }}
                <UButton v-if="isOff(d)" type="button" variant="soft" size="sm" @click="d.carbs = carbsToFill(n(d.kcal), gramsOf(d))">{{ t('nutrition.fill') }}</UButton>
              </p>
            </li>
          </ol>
          <UButton v-if="form.mode === 'week' && form.days.length < 7" class="mt-5" variant="soft" icon="i-lucide-plus" @click="addDay">{{ t('nutrition.addDay') }}</UButton>
          <p v-if="low" role="alert" class="mt-5 flex gap-2 max-w-prose rounded-xl bg-(--rest) text-(--rest-text) p-3"><UIcon name="i-lucide-triangle-alert" class="size-5 shrink-0 mt-0.5" />{{ t('nutrition.low', { n: number(LOW_KCAL) }) }}</p>
        </section>

        <section v-if="form.mode !== 'same'" aria-labelledby="week">
          <h2 id="week" :class="heading" class="mb-4">{{ t('nutrition.week') }}</h2>
          <NutritionWeek v-if="form.mode === 'week'" v-model:week="form.week" :days="form.days" />
          <div v-else class="flex flex-wrap items-center gap-3"><span class="text-toned">{{ t('nutrition.trainings') }}</span><USelect v-model="trainings" :items="[1, 2, 3, 4, 5, 6, 7]" :aria-label="t('nutrition.trainings')" class="num w-20" /></div>
          <div class="mt-6 flex flex-wrap items-end gap-x-8 gap-y-4">
            <p><span class="block text-toned">{{ t('nutrition.average') }}</span><strong class="num text-3xl font-bold tracking-tight text-highlighted">{{ number(average.kcal) }} kcal</strong><span class="num block text-sm text-muted">{{ t('nutrition.short', average) }}</span></p>
            <UFormField :label="t('nutrition.fitLabel')" :help="t('nutrition.fitHelp')"><div class="flex gap-2"><UInput v-model.number="wanted" type="number" inputmode="numeric" min="800" max="8000" :placeholder="String(average.kcal)" class="num w-32"><template #trailing><span class="text-muted">kcal</span></template></UInput><UButton type="button" variant="soft" :disabled="!wanted || wanted < 800 || wanted > 8000" @click="fit">{{ t('nutrition.fit') }}</UButton></div></UFormField>
          </div>
        </section>

        <section aria-labelledby="supplements">
          <h2 id="supplements" :class="heading">{{ t('nutrition.supplements') }}</h2>
          <p class="mt-1 text-toned max-w-prose">{{ t('nutrition.supplementsText') }}</p>
          <ul v-if="form.supplements.length" class="mt-4">
            <li v-for="(s, i) in form.supplements" :key="s.id" class="border-t border-default py-4 grid gap-3 grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.3fr)_auto] items-end">
              <UFormField :label="t('nutrition.supplement.name')"><UInput v-model="s.name" :placeholder="t('nutrition.supplement.namePlaceholder')" required maxlength="60" class="w-full" /></UFormField>
              <UFormField :label="t('nutrition.supplement.dose')"><UInput v-model="s.dose" :placeholder="t('nutrition.supplement.dosePlaceholder')" maxlength="60" class="w-full" /></UFormField>
              <UFormField :label="t('nutrition.supplement.when')"><USelect v-model="s.when" :items="MOMENTS.map(m => ({ value: m, label: t(`nutrition.moment.${m}`) }))" class="w-full" /></UFormField>
              <UFormField :label="t('nutrition.supplement.days')"><USelect v-model="s.days" :items="(['all', 'training', 'rest'] as const).map(v => ({ value: v, label: t(`nutrition.on_days.${v}`) }))" class="w-full" /></UFormField>
              <UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" class="justify-self-start" :aria-label="t('nutrition.supplement.remove', { name: s.name || i + 1 })" @click="form.supplements.splice(i, 1)" />
              <UInput v-model="s.note" :aria-label="t('nutrition.supplement.note', { name: s.name })" :placeholder="t('nutrition.supplement.notePlaceholder')" maxlength="200" class="col-span-full" />
            </li>
          </ul>
          <UButton v-if="form.supplements.length < 20" class="mt-4" variant="soft" icon="i-lucide-plus" @click="addSupplement">{{ t('nutrition.supplement.add') }}</UButton>
        </section>

        <section aria-labelledby="extra" class="max-w-xl">
          <h2 id="extra" :class="heading" class="mb-4">{{ t('nutrition.extra') }}</h2>
          <div class="grid grid-cols-2 gap-4 mb-4">
            <UFormField :label="t('nutrition.water')" :hint="t('state.optional')"><UInput v-model.number="form.water" type="number" inputmode="decimal" min="0" max="10" step="0.1" class="num w-full"><template #trailing><span class="text-muted">{{ t('nutrition.litres') }}</span></template></UInput></UFormField>
            <UFormField :label="t('nutrition.fiber')" :hint="t('state.optional')"><UInput v-model.number="form.fiber" type="number" inputmode="numeric" min="0" max="150" class="num w-full"><template #trailing><span class="text-muted">g</span></template></UInput></UFormField>
          </div>
          <UFormField :label="t('nutrition.note')" :help="t('nutrition.noteHelp')"><UTextarea v-model="form.note" autoresize :rows="2" maxlength="500" class="w-full" /></UFormField>
        </section>

        <div>
          <div class="flex flex-wrap items-center gap-3">
            <UButton type="submit" :loading="busy" :disabled="!parsed.success || !changed || !!data.archivedAt">{{ t(target ? 'nutrition.update' : 'nutrition.send') }}</UButton>
            <UButton v-if="target" type="button" variant="ghost" color="error" @click="removing = true">{{ t('nutrition.remove') }}</UButton>
          </div>
          <p class="mt-4 text-sm text-muted max-w-prose">{{ t('nutrition.legal') }}</p>
        </div>
      </div>

      <figure class="xl:sticky xl:top-6 self-start max-xl:order-first max-xl:hidden">
        <figcaption class="mb-4 font-medium text-highlighted">{{ t('nutrition.preview') }}</figcaption>
        <MacroRing :grams="gramsOf(preview)" class="w-56"><p class="num text-4xl font-bold tracking-tight text-highlighted">{{ number(n(preview.kcal)) }}</p><p class="text-sm text-toned">{{ form.mode === 'same' ? t('nutrition.unit') : preview.name }}</p></MacroRing>
        <dl class="mt-6 space-y-2 w-56"><div v-for="m in macros" :key="m" class="num flex items-center gap-2"><dt class="flex flex-1 items-center gap-2"><span class="size-2.5 rounded-full" :style="{ background: `var(--macro-${m})` }" aria-hidden="true" />{{ t(`nutrition.macro.${m}`) }}</dt><dd class="font-semibold text-highlighted">{{ n(preview[m]) }} g</dd><dd class="w-11 text-right text-muted">{{ shares[m] }}%</dd></div></dl>
      </figure>
    </form>
    <section v-if="energy.length" class="mt-14" aria-labelledby="energy">
      <h2 id="energy" :class="heading">{{ t('nutrition.energy') }}</h2>
      <p class="mt-1 mb-6 text-toned max-w-prose">{{ t('nutrition.energyText') }}</p>
      <div class="grid gap-x-14 gap-y-10 lg:grid-cols-2">
        <div v-for="x in energy" :key="x.kind">
          <DayBars :days="x.days" :label="t(`nutrition.${x.kind}`)" :goal="x.kind === 'eaten' ? target?.kcal : null" :goal-label="x.kind === 'eaten' && target ? t('nutrition.goal', { n: number(target.kcal) }) : undefined" :format="v => `${number(v)} kcal`" :date="shortDate" :missing="t('habits.missing')" />
          <p class="num mt-2 font-semibold text-highlighted">{{ t('habits.average', { n: `${number(x.average)} kcal` }) }}</p>
        </div>
      </div>
    </section>
    <section v-if="past.length || weight.length > 1" class="mt-14 grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-2">
      <LineChart v-if="weight.length > 1" :date="date" :decimal="decimal" :points="weight" :label="t('measure.weight')" :odd="values => t('measure.odd', { values })" unit="kg" />
      <div v-if="past.length">
        <h2 class="mb-2 font-medium text-highlighted">{{ t('nutrition.history') }}</h2>
        <ul><li v-for="x in past" :key="x.since" class="num flex flex-wrap items-baseline justify-between gap-x-4 border-b border-default py-2.5"><span><strong class="text-highlighted">{{ number(x.kcal) }} kcal</strong> <span class="text-sm text-muted">{{ x.plan && x.plan.mode !== 'same' ? t(`nutrition.mode.${x.plan.mode}`) : t('nutrition.short', x) }}</span></span><span class="text-sm text-muted">{{ date(x.since) }} – {{ date(x.until!) }}</span></li></ul>
      </div>
    </section>
    <ConfirmDialog v-model:open="removing" :title="t('nutrition.removeTitle')" :text="t('nutrition.removeText')" :action="t('nutrition.remove')" @confirm="remove" />
  </div>
</template>
