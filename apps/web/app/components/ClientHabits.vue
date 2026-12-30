<script setup lang="ts">
import { averageOf, HABITS, habitGoalsSchema, lastDays } from '@buildup/shared'
import type { Habit } from '@buildup/shared'

const props = defineProps<{ data: ClientDetail }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { number, shortDate } = useWhen()
/** Il coach ragiona in ore e litri, i dati sono in minuti e millilitri. */
const UNIT: Record<Habit, number> = { steps: 1, sleep: 60, water: 1000 }
const plain = (h: Habit) => { const v = props.data.habits?.[h]; return v ? v / UNIT[h] : undefined }
const form = reactive<Record<Habit, number | '' | undefined>>({ steps: plain('steps'), sleep: plain('sleep'), water: plain('water') })
const goals = computed(() => habitGoalsSchema.safeParse(Object.fromEntries(HABITS.map(h => [h, form[h] ? Math.round(Number(form[h]) * UNIT[h]) : null]))))
const changed = computed(() => JSON.stringify(goals.value.data) !== JSON.stringify(habitGoalsSchema.parse(props.data.habits ?? {})))
const busy = ref(false)
async function save() {
  busy.value = true
  const empty = HABITS.every(h => !form[h])
  if (await attempt(() => $fetch(`/api/v1/clients/${props.data.id}` as string, { method: 'PATCH', body: { habits: empty ? null : goals.value.data } }))) emit('changed')
  busy.value = false
}
const span = ref(28)
const charts = computed(() => HABITS.map(h => ({ h, days: lastDays(props.data.daily, h, span.value, isoDay()), goal: props.data.habits?.[h] ?? null }))
  .filter(c => c.days.some(d => d.value !== null)).map((c) => {
    const known = c.days.filter(d => d.value !== null)
    return { ...c, average: averageOf(c.days)!, known: known.length, met: c.goal ? known.filter(d => d.value! >= c.goal!).length : null }
  }))
const show = (h: Habit) => (v: number) => t(`habits.value.${h}`, { n: h === 'sleep' ? Math.floor(v / 60) : number(v / UNIT[h]), m: String(v % 60).padStart(2, '0') })
</script>

<template>
  <div class="space-y-12">
    <form class="max-w-3xl" @submit.prevent="save">
      <h2 class="text-lg font-semibold text-highlighted">{{ t('habits.goals') }}</h2>
      <p class="text-toned max-w-prose">{{ t('habits.goalsText') }}</p>
      <div class="mt-4 grid gap-4 sm:grid-cols-3">
        <UFormField v-for="h in HABITS" :key="h" :label="t(`habits.${h}`)" :hint="t('state.optional')">
          <UInput v-model.number="form[h]" type="number" :min="{ steps: 500, sleep: 3, water: 0.25 }[h]" :max="{ steps: 60000, sleep: 14, water: 8 }[h]" :step="{ steps: 1, sleep: 0.25, water: 0.25 }[h]" inputmode="decimal" class="num w-full"><template #trailing><span class="text-muted">{{ t(`habits.unit.${h}`) }}</span></template></UInput>
        </UFormField>
      </div>
      <UButton class="mt-4" type="submit" :loading="busy" :disabled="!goals.success || !changed || !!data.archivedAt">{{ t('habits.save') }}</UButton>
    </form>
    <EmptyState v-if="!charts.length" class="!py-0" :title="t('habits.empty')" :text="t('habits.emptyText')" />
    <section v-else aria-labelledby="habit-trend">
      <div class="mb-5 flex flex-wrap items-center justify-between gap-3"><h2 id="habit-trend" class="text-lg font-semibold text-highlighted">{{ t('habits.trend') }}</h2><USelect v-model="span" :items="[14, 28, 84].map(n => ({ value: n, label: t('habits.days', { n }) }))" :aria-label="t('habits.span')" class="w-40" /></div>
      <div class="grid gap-x-14 gap-y-10 lg:grid-cols-2">
        <div v-for="c in charts" :key="c.h">
          <DayBars :days="c.days" :label="t(`habits.${c.h}`)" :goal="c.goal" :goal-label="c.goal ? t('habits.goal', { n: show(c.h)(c.goal) }) : undefined" :format="show(c.h)" :date="shortDate" :missing="t('habits.missing')" />
          <p class="num mt-2 text-toned"><strong class="text-highlighted">{{ t('habits.average', { n: show(c.h)(c.average) }) }}</strong><template v-if="c.met !== null">, {{ t('habits.met', { n: c.met, of: c.known }) }}</template></p>
        </div>
      </div>
    </section>
  </div>
</template>
