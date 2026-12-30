<script setup lang="ts">
import { EATEN_CONSENT, averageOf, lastDays, macros, macroShares, weekdayOf } from '@buildup/shared'

const { t, localeProperties } = useI18n()
const account = useAccountStore()
const intake = useIntakeStore()
const format = useFormat()
useTone(() => undefined)
const habits = useHabitsStore()
onMounted(() => Promise.all([intake.load(), habits.load()]))

const today = weekdayOf(Date.now())
const chosen = ref(today)
const weekly = computed(() => intake.plan?.mode === 'week')
const shown = computed(() => intake.forDay(weekly.value ? chosen.value : today))
const shares = computed(() => shown.value && macroShares(shown.value))
const dayName = (i: number, weekday: 'narrow' | 'long') => new Intl.DateTimeFormat(localeProperties.value.language ?? 'it-IT', { weekday, timeZone: 'UTC' }).format(Date.UTC(2027, 0, 4 + i))
const week = computed(() => Array.from({ length: 7 }, (_, i) => ({ i, day: intake.forDay(i)! })))
const top = computed(() => Math.max(1, ...week.value.map(w => w.day.kcal)))
/** Lette da Health Connect: mangiate, se le segni in un'altra app, e bruciate. */
const energy = computed(() => (['eaten', 'burned'] as const).map(kind => ({ kind, days: kind === 'eaten' ? habits.days('eaten') : lastDays(account.extras?.daily ?? [], kind, 14, isoDay()) })).filter(x => x.days.some(d => d.value !== null)))
/* Il totale di oggi, scritto a mano. Se arriva anche da un'altra app, vale quello scritto. */
const asked = computed(() => intake.now?.kcal ?? 0)
const left = computed(() => {
  if (habits.eaten === null) return t('calories.todayNone')
  const rest = asked.value - habits.eaten
  return rest ? t(rest > 0 ? 'calories.left' : 'calories.over', { n: t('calories.kcal', { n: format.number(Math.abs(rest)) }) }) : t('calories.exact')
})
const writing = ref(false)
const typed = ref('')
const wrong = ref(false)
function write() {
  typed.value = habits.eaten === null ? '' : String(habits.eaten)
  wrong.value = false
  writing.value = true
}
async function saveEaten() {
  const value = Number(typed.value.replace(/[\s.]/g, ''))
  wrong.value = !typed.value.trim() || !Number.isInteger(value) || value < 0 || value > 15_000
  if (wrong.value) return
  await habits.set('eaten', value)
  writing.value = false
}
const moments = computed(() => [...Map.groupBy(intake.supplements, s => s.when)])
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('calories.title')" :done="{}"><p v-if="intake.target" class="text-pretty">{{ t('calories.from', { coach: account.extras?.coach ?? '' }) }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-10 -mt-4">
      <template v-if="intake.target && shown && shares">
        <div v-if="intake.plan?.mode === 'training'" class="mb-7">
          <div role="group" :aria-label="t('calories.trainingLabel')" class="flex p-1 rounded-full bg-muted">
            <button v-for="v in [true, false]" :key="String(v)" type="button" :aria-pressed="intake.training === v" :disabled="intake.locked" class="flex-1 min-h-12 px-3 rounded-full font-semibold" :class="intake.training === v ? 'tone-button text-white' : 'text-toned'" @click="intake.setTraining(v)">{{ t(v ? 'calories.trainingDay' : 'calories.restDay') }}</button>
          </div>
          <p v-if="intake.locked" class="mt-2 text-center text-toned">{{ t('calories.trainedToday') }}</p>
        </div>
        <ol v-else-if="weekly" class="mb-8 grid grid-cols-7 gap-1.5" :aria-label="t('calories.week')">
          <li v-for="w in week" :key="w.i">
            <button type="button" :aria-pressed="chosen === w.i" :aria-label="`${dayName(w.i, 'long')}, ${w.day.name}, ${t('calories.kcal', { n: format.number(w.day.kcal) })}`" class="w-full h-24 flex flex-col items-center justify-end gap-1.5 rounded-2xl pb-2 -outline-offset-2" :class="{ 'bg-muted': chosen === w.i }" @click="chosen = w.i">
              <span class="w-5 rounded-full transition-colors duration-150" :class="chosen === w.i ? 'tone-button' : 'bg-accented'" :style="{ height: `${Math.max(14, w.day.kcal / top * 52)}px` }" />
              <span class="uppercase text-sm" :class="w.i === today ? 'font-bold text-highlighted underline underline-offset-4 decoration-2' : 'font-medium text-toned'">{{ dayName(w.i, 'narrow') }}</span>
            </button>
          </li>
        </ol>

        <MacroRing :grams="shown" class="mx-auto w-64 max-w-full">
          <p v-if="weekly" class="text-toned first-letter:uppercase">{{ chosen === today ? t('calories.now') : dayName(chosen, 'long') }}</p>
          <p class="num text-5xl font-bold tracking-tight text-highlighted">{{ format.number(shown.kcal) }}</p>
          <p class="mt-1 text-toned">{{ shown.name ? 'kcal' : t('calories.unit') }}</p>
        </MacroRing>
        <p v-if="weekly" class="mt-4 text-center text-lg font-semibold text-highlighted">{{ shown.name }}</p>
        <dl class="mt-8 grid grid-cols-3 gap-3">
          <div v-for="m in macros" :key="m">
            <dt class="flex items-center gap-1.5 text-sm font-medium text-toned"><span class="size-2.5 shrink-0 rounded-full" :style="{ background: `var(--macro-${m})` }" aria-hidden="true" />{{ t(`calories.macro.${m}`) }}</dt>
            <dd class="num mt-1 text-3xl font-bold tracking-tight text-highlighted">{{ t('calories.grams', { n: format.number(shown[m]) }) }}</dd>
            <dd class="num text-sm text-muted text-pretty">{{ t('calories.share', { n: shares[m] }) }}</dd>
          </div>
        </dl>
        <p v-if="intake.plan?.water || intake.plan?.fiber" class="num mt-7 flex flex-wrap gap-x-7 gap-y-2 text-lg text-highlighted">
          <span v-if="intake.plan.water" class="flex items-center gap-2"><UIcon name="i-lucide-glass-water" class="size-5 text-muted" />{{ t('calories.water', { n: format.decimal(String(intake.plan.water)) }) }}</span>
          <span v-if="intake.plan.fiber" class="flex items-center gap-2"><UIcon name="i-lucide-wheat" class="size-5 text-muted" />{{ t('calories.fiber', { n: intake.plan.fiber }) }}</span>
        </p>

        <section class="mt-10 flex items-center justify-between gap-4 rounded-3xl bg-(--selected) text-(--selected-text) p-5" aria-labelledby="eaten-today">
          <div class="min-w-0">
            <h2 id="eaten-today" class="font-medium">{{ t('calories.eatenToday') }}</h2>
            <p v-if="habits.eaten !== null" class="num text-3xl font-bold tracking-tight" role="status">{{ t('calories.kcal', { n: format.number(habits.eaten) }) }}</p>
            <p class="num text-pretty">{{ left }}</p>
          </div>
          <UButton size="xl" class="shrink-0" :label="t(habits.eaten === null ? 'calories.write' : 'calories.edit')" :aria-label="`${t(habits.eaten === null ? 'calories.write' : 'calories.edit')}: ${t('calories.eatenToday')}`" @click="write" />
        </section>

        <section v-if="energy.length" class="mt-10 space-y-8" aria-labelledby="energy">
          <div><h2 id="energy" class="text-xl font-semibold text-highlighted">{{ t('calories.energy') }}</h2><p class="text-toned text-pretty">{{ t('calories.energyText') }}</p></div>
          <div v-for="x in energy" :key="x.kind">
            <DayBars :days="x.days" :label="t(`calories.${x.kind}`)" :goal="x.kind === 'eaten' ? shown.kcal : null" :format="v => t('calories.kcal', { n: format.number(v) })" :date="format.shortDay" :missing="t('habits.none')" />
            <p class="num mt-2 text-lg font-semibold text-highlighted">{{ t('habits.average', { n: t('calories.kcal', { n: format.number(averageOf(x.days)!) }) }) }}</p>
          </div>
        </section>

        <section v-if="moments.length" class="mt-10" aria-labelledby="supplements">
          <h2 id="supplements" class="text-xl font-semibold text-highlighted">{{ t('calories.supplements') }}</h2>
          <p class="text-toned">{{ t('calories.supplementsText') }}</p>
          <div v-for="[when, list] in moments" :key="when" class="mt-5">
            <h3 class="font-semibold text-toned">{{ t(`calories.moment.${when}`) }}</h3>
            <button v-for="s in list" :key="s.id" type="button" role="checkbox" :aria-checked="intake.taken.includes(s.id)" class="w-full flex items-center gap-4 min-h-16 py-2.5 text-left" @click="intake.toggle(s.id)">
              <span class="size-9 shrink-0 rounded-full grid place-items-center transition-colors duration-150" :class="intake.taken.includes(s.id) ? 'tone-button text-white' : 'ring-2 ring-inset ring-(--ui-border-accented)'"><UIcon v-if="intake.taken.includes(s.id)" name="i-lucide-check" class="size-5" /></span>
              <span class="flex-1 min-w-0"><span class="block text-lg font-semibold text-highlighted">{{ s.name }}</span><span v-if="s.note" class="block text-toned text-pretty">{{ s.note }}</span></span>
              <span class="num shrink-0 text-lg text-highlighted">{{ s.dose }}</span>
            </button>
          </div>
        </section>

        <section v-if="intake.target.note" class="mt-9 rounded-3xl tone-button text-white p-5"><h2>{{ t('calories.noteFrom', { coach: account.extras?.coach ?? '' }) }}</h2><p class="mt-1 text-lg font-medium whitespace-pre-line text-pretty">{{ intake.target.note }}</p></section>
        <p v-if="account.extras?.nutrition" class="num mt-8 text-toned">{{ t('calories.since', { date: format.shortDay(account.extras.nutrition.since) }) }}</p>
        <p class="mt-2 text-sm text-muted text-pretty">{{ t('calories.care') }}</p>
      </template>
      <p v-else class="py-6 text-lg text-toned text-pretty">{{ t(account.mode === 'demo' ? 'calories.demo' : 'calories.none') }}</p>
    </main>
    <USlideover v-model:open="writing" side="bottom" :title="t('calories.eatenToday')" :description="t('calories.writeText')">
      <template #body>
        <ConsentGate kind="health" current :since="EATEN_CONSENT">
          <form id="eaten" @submit.prevent="saveEaten">
            <label class="block"><span class="block mb-1 text-sm text-muted">{{ t('calories.field') }}</span><input v-model="typed" type="text" inputmode="numeric" autocomplete="off" maxlength="6" class="num w-full h-16 rounded-2xl bg-muted px-4 text-3xl font-bold text-highlighted focus:outline-2 outline-primary" :aria-invalid="wrong"></label>
            <p v-if="wrong" role="alert" class="mt-2 text-error">{{ t('calories.wrong') }}</p>
          </form>
        </ConsentGate>
      </template>
      <template v-if="habits.eatenConsented" #footer><UButton size="xl" block type="submit" form="eaten" :label="t('calories.saveToday')" /></template>
    </USlideover>
  </div>
</template>
