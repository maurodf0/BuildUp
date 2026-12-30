<script setup lang="ts">
import { HABITS_CONSENT, averageOf } from '@buildup/shared'
import type { Habit } from '@buildup/shared'

const { t } = useI18n()
const habits = useHabitsStore()
const account = useAccountStore()
const format = useFormat()
useTone(() => undefined)
onMounted(() => habits.load())
const ICON: Record<Habit, string> = { steps: 'i-lucide-footprints', sleep: 'i-lucide-moon', water: 'i-lucide-glass-water' }
const GLASS = 250
const editing = ref<Habit>()
const draft = ref(0)
const STEP: Record<Habit, number> = { steps: 500, sleep: 15, water: GLASS }
const MAX: Record<Habit, number> = { steps: 100_000, sleep: 1200, water: 10_000 }
function edit(h: Habit) {
  const item = habits.items.find(i => i.habit === h)!
  draft.value = item.value ?? item.goal ?? { steps: 6000, sleep: 420, water: 0 }[h]
  editing.value = h
}
const move = (h: Habit, direction: 1 | -1) => { draft.value = Math.min(MAX[h], Math.max(0, draft.value + direction * STEP[h])) }
async function save() {
  await habits.set(editing.value!, draft.value)
  editing.value = undefined
}
const water = computed(() => habits.items.find(i => i.habit === 'water')!)
/** Un bicchiere per ogni 250 ml dell'obiettivo; chi beve di più ne vede comparire altri. */
const glasses = computed(() => {
  const value = water.value.value ?? 0
  const n = Math.min(16, Math.max(Math.ceil((water.value.goal ?? 2000) / GLASS), Math.ceil(value / GLASS), 4))
  return Array.from({ length: n }, (_, i) => Math.min(1, Math.max(0, value / GLASS - i)))
})
const rows = computed(() => habits.items.filter(i => i.habit !== 'water').map(i => ({ ...i, days: habits.days(i.habit) })))
const some = (days: { value: number | null }[]) => days.filter(d => d.value !== null).length > 1
const waterDays = computed(() => habits.days('water'))
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('habits.title')" :done="{}"><p class="text-pretty">{{ account.solo ? t('solo.habits') : t('habits.text', { coach: account.extras?.coach ?? '' }) }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-10 -mt-4">
      <ConsentGate kind="health" current :since="HABITS_CONSENT">
        <section class="rounded-3xl tone-button text-white p-5" aria-labelledby="water">
          <div class="flex items-start justify-between gap-4">
            <div>
              <h2 id="water" class="text-lg font-semibold">{{ t('habits.water') }}</h2>
              <p class="num mt-1 flex items-baseline gap-2"><strong class="text-4xl font-bold tracking-tight" role="status">{{ water.value === null ? t('habits.none') : format.habit('water', water.value) }}</strong><span v-if="water.goal">{{ t('habits.goal', { n: format.habit('water', water.goal) }) }}</span></p>
            </div>
            <button type="button" class="size-12 -mt-1 -mr-1 shrink-0 rounded-full grid place-items-center active:bg-white/20 focus-visible:outline-white" :aria-label="t('habits.editLabel', { name: t('habits.water') })" @click="edit('water')"><UIcon name="i-lucide-pencil" class="size-5" /></button>
          </div>
          <div class="mt-5 grid gap-2" :style="{ gridTemplateColumns: `repeat(${Math.ceil(glasses.length / (glasses.length > 6 ? 2 : 1))}, minmax(0, 1fr))` }" aria-hidden="true">
            <span v-for="(fill, i) in glasses" :key="i" class="relative h-13 overflow-hidden rounded-t-md rounded-b-2xl bg-white/20"><span class="absolute inset-0 bg-white origin-bottom transition-transform duration-200" :style="{ transform: `scaleY(${fill})` }" /></span>
          </div>
          <button type="button" class="mt-5 w-full min-h-14 rounded-full bg-white text-(--tone-deep) text-lg font-semibold flex items-center justify-center gap-2 active:bg-white/85 focus-visible:outline-white" @click="habits.set('water', Math.min(MAX.water, (water.value ?? 0) + GLASS))"><UIcon name="i-lucide-plus" class="size-6" />{{ t('habits.glass') }}</button>
        </section>
        <DayBars v-if="some(waterDays)" class="mt-6" :days="waterDays" :label="t('habits.trend')" :goal="water.goal" :goal-label="t('habits.average', { n: format.habit('water', averageOf(waterDays)!) })" :format="v => format.habit('water', v)" :date="format.shortDay" :missing="t('habits.none')" />

        <section v-for="i in rows" :key="i.habit" class="mt-9 border-t border-default pt-6" :aria-labelledby="i.habit">
          <div class="flex items-start justify-between gap-4">
            <div>
              <h2 :id="i.habit" class="flex items-center gap-2 text-lg font-semibold text-highlighted"><UIcon :name="ICON[i.habit]" class="size-5 text-(--selected-text)" />{{ t(`habits.${i.habit}`) }}</h2>
              <p class="num mt-1 flex items-baseline gap-2"><strong class="font-bold tracking-tight text-highlighted" :class="i.value === null ? 'text-2xl' : 'text-4xl'" role="status">{{ i.value === null ? t('habits.none') : format.habit(i.habit, i.value) }}</strong><span v-if="i.goal" class="text-toned">{{ t('habits.goal', { n: format.habit(i.habit, i.goal) }) }}</span></p>
            </div>
            <UButton size="xl" variant="soft" class="shrink-0" :label="t(i.value === null ? 'habits.write' : 'habits.edit')" :aria-label="t('habits.editLabel', { name: t(`habits.${i.habit}`) })" @click="edit(i.habit)" />
          </div>
          <DayBars v-if="some(i.days)" class="mt-5" :days="i.days" :label="t('habits.trend')" :goal="i.goal" :goal-label="t('habits.average', { n: format.habit(i.habit, averageOf(i.days)!) })" :format="v => format.habit(i.habit, v)" :date="format.shortDay" :missing="t('habits.none')" />
        </section>
        <NuxtLink v-if="hasHealth()" to="/progressi?sezione=attivita" class="mt-8 flex items-center justify-between gap-4 min-h-14 border-y border-default py-2 text-toned"><span>{{ t('habits.import') }}</span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0" /></NuxtLink>
      </ConsentGate>
    </main>
    <USlideover :open="!!editing" side="bottom" :title="editing && t(`habits.${editing}`)" :description="t('habits.today')" @update:open="v => { if (!v) editing = undefined }">
      <template #body>
        <div v-if="editing" class="flex items-center justify-between gap-4 py-2">
          <button type="button" class="size-16 shrink-0 rounded-full bg-muted grid place-items-center active:bg-accented" :aria-label="t('field.amountLess')" @click="move(editing, -1)"><UIcon name="i-lucide-minus" class="size-7" /></button>
          <p class="num text-4xl font-bold tracking-tight text-highlighted text-center" aria-live="polite">{{ format.habit(editing, draft) }}</p>
          <button type="button" class="size-16 shrink-0 rounded-full bg-muted grid place-items-center active:bg-accented" :aria-label="t('field.amountMore')" @click="move(editing, 1)"><UIcon name="i-lucide-plus" class="size-7" /></button>
        </div>
      </template>
      <template #footer><UButton size="xl" block :label="t('habits.save')" @click="save" /></template>
    </USlideover>
  </div>
</template>
