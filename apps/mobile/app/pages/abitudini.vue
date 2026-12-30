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
const charts = computed(() => habits.items.map(i => ({ ...i, days: habits.days(i.habit) })).filter(c => c.days.filter(d => d.value !== null).length > 1))
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('habits.title')" :done="{}"><p class="text-pretty">{{ t('habits.text', { coach: account.extras?.coach ?? '' }) }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-10 -mt-4">
      <ConsentGate kind="health" current :since="HABITS_CONSENT">
        <ul class="space-y-3">
          <li v-for="i in habits.items" :key="i.habit" class="rounded-3xl bg-muted p-5">
            <div class="flex items-center gap-3"><UIcon :name="ICON[i.habit]" class="size-6 text-(--selected-text)" /><h2 class="flex-1 text-lg font-semibold text-highlighted">{{ t(`habits.${i.habit}`) }}</h2><p v-if="i.goal" class="num text-toned">{{ t('habits.goal', { n: format.habit(i.habit, i.goal) }) }}</p></div>
            <p class="num mt-3 text-4xl font-bold tracking-tight text-highlighted" role="status">{{ i.value === null ? t('habits.none') : format.habit(i.habit, i.value) }}</p>
            <div v-if="i.goal" class="mt-3 h-2.5 rounded-full bg-accented overflow-hidden" role="progressbar" :aria-label="t(`habits.${i.habit}`)" aria-valuemin="0" :aria-valuemax="i.goal" :aria-valuenow="Math.min(i.value ?? 0, i.goal)"><div class="h-full rounded-full tone-button origin-left transition-transform duration-150" :style="{ transform: `scaleX(${Math.min(1, (i.value ?? 0) / i.goal)})` }" /></div>
            <div class="mt-4 flex gap-2">
              <UButton v-if="i.habit === 'water'" size="xl" class="flex-1 justify-center" icon="i-lucide-plus" :label="t('habits.glass')" @click="habits.set('water', Math.min(MAX.water, (i.value ?? 0) + GLASS))" />
              <UButton size="xl" variant="soft" class="flex-1 justify-center" :label="t(i.value === null ? 'habits.write' : 'habits.edit')" :aria-label="t('habits.editLabel', { name: t(`habits.${i.habit}`) })" @click="edit(i.habit)" />
            </div>
          </li>
        </ul>
        <section v-if="charts.length" class="mt-10 space-y-9" :aria-label="t('habits.trend')">
          <div v-for="c in charts" :key="c.habit">
            <DayBars :days="c.days" :label="t(`habits.${c.habit}`)" :goal="c.goal" :format="v => format.habit(c.habit, v)" :date="format.shortDay" :missing="t('habits.none')" />
            <p class="num mt-2 text-lg font-semibold text-highlighted">{{ t('habits.average', { n: format.habit(c.habit, averageOf(c.days)!) }) }}</p>
          </div>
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
