<script setup lang="ts">
import { compareBest, daySlots, testResults, volumeOf, workoutMinutes } from '@buildup/shared'
import type { Exercise, LoggedSet } from '@buildup/shared'
import type { SessionDetail } from '~/db/repository'

const { $database } = useNuxtApp()
const { t } = useI18n()
const saveState = useSaveState()
definePageMeta({ layout: 'focus' })
const format = useFormat()
const id = useRoute().params.id as string

interface Line { key: string, exercise: Exercise, sets: LoggedSet[], change?: string, kg: number, added: boolean }
const session = shallowRef<SessionDetail | null>(null)
const lines = shallowRef<Line[]>([])

const repo = await $database()
session.value = await repo.session(id)
if (session.value) {
  const { snapshot, sets, startedAt } = session.value
  for (const slot of daySlots(snapshot.day)) {
    // Aggiunto e mai iniziato: non è un esercizio saltato.
    if (slot.added && !sets.some(s => s.slotId === slot.id)) continue
    // Con una sostituzione a metà, lo stesso posto contiene due esercizi: si mostrano separati.
    const ids = [...new Set(sets.filter(s => s.slotId === slot.id).map(s => s.exerciseId))]
    for (const exerciseId of ids.length ? ids : [slot.exerciseId]) {
      const exercise = snapshot.exercises.find(e => e.id === exerciseId)!
      const done = sets.filter(s => s.slotId === slot.id && s.exerciseId === exerciseId).sort((a, b) => a.setIndex - b.setIndex)
      const [before] = await repo.history(exerciseId, startedAt, 1)
      lines.value = [...lines.value, { key: slot.id + exerciseId, exercise, sets: done, change: describe(exercise, done, before?.sets ?? []), kg: volumeOf(done, [exercise]), added: !!slot.added && !session.value.free }]
    }
  }
}

function describe(exercise: Exercise, done: LoggedSet[], before: LoggedSet[]) {
  const change = compareBest(done, before)
  if (!change || change.direction === 'same') return undefined
  const unit = change.kind === 'weight' ? 'weight' : exercise.measure
  return t(`recap.${change.direction}.${unit}`, { n: format.decimal(change.difference) })
}
useTone(() => session.value?.dayId)
/** Il coach lo deve ancora confermare: qui si dice cosa è uscito, non che è già il nuovo massimale. */
const tested = computed(() => session.value ? testResults(session.value).map(r => ({ ...r, name: session.value!.snapshot.exercises.find(e => e.id === r.exerciseId)!.name })) : [])
const minutes = computed(() => (session.value && workoutMinutes(session.value)) ?? 1)
const done = computed(() => lines.value.filter(l => l.sets.length))
const figures = computed(() => [
  { key: 'duration', value: minutes.value < 60 ? t('recap.min', { n: minutes.value }) : t('recap.hours', { h: Math.floor(minutes.value / 60), m: minutes.value % 60 }) },
  // La somma delle righe qui sotto, così i conti tornano.
  { key: 'moved', value: `${format.number(lines.value.reduce((n, l) => n + l.kg, 0))} kg` },
  { key: 'setsLabel', value: String(session.value?.sets.length ?? 0) },
  { key: 'exercises', value: done.value.length < lines.value.length ? t('recap.of', { done: done.value.length, total: lines.value.length }) : String(done.value.length) },
].filter(f => f.key !== 'moved' || lines.value.some(l => l.kg)))

/* Calorie, battito e passi misurati da altre app mentre ci si allenava. Un orologio li consegna in ritardo: si rilegge a ogni ritorno. */
const health = useHealthStore()
const measured = shallowRef<DuringWorkout>()
const readings = computed(() => {
  const m = measured.value
  if (!m) return []
  return [
    m.burned && { key: 'burned', value: t('recap.kcal', { n: format.number(Math.round(m.burned)) }) },
    m.heartAvg && { key: 'heartAvg', value: t('recap.bpm', { n: Math.round(m.heartAvg) }) },
    m.heartMax && { key: 'heartMax', value: t('recap.bpm', { n: Math.round(m.heartMax) }) },
    m.steps && { key: 'steps', value: format.number(m.steps) },
  ].filter(x => !!x)
})
async function measure() {
  if (!session.value || document.visibilityState !== 'visible') return
  measured.value = await health.during(session.value.startedAt, session.value.startedAt + minutes.value * 60_000)
}
const offer = computed(() => health.status?.available === 'yes' && !health.linked)
onMounted(() => {
  void health.load().then(measure)
  document.addEventListener('visibilitychange', measure)
})
onBeforeUnmount(() => document.removeEventListener('visibilitychange', measure))
</script>

<template>
  <div class="min-h-dvh flex flex-col">
    <PageField :title="$t(session ? 'recap.done' : 'recap.missing')">
      <template v-if="session" #before><span class="recap-check mb-4 grid place-items-center size-16 rounded-full bg-white text-(--tone-deep)"><UIcon :name="saveState.state === 'error' ? 'i-lucide-triangle-alert' : 'i-lucide-check'" class="size-9" /></span></template>
      <template v-if="session">
        <p class="text-lg">{{ session.snapshot.day.name }}, {{ format.day(session.startedAt) }}</p>
        <p role="status" class="mt-1 flex items-center gap-1.5 text-lg font-medium"><UIcon :name="saveState.state === 'error' ? 'i-lucide-triangle-alert' : saveState.state === 'saving' ? 'i-lucide-loader-circle' : 'i-lucide-check'" class="size-5" />{{ saveState.label === $t('sync.done') ? $t('recap.synced') : saveState.label }}</p>
      </template>
    </PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-6">
      <dl v-if="session" class="grid grid-cols-2 gap-x-6 gap-y-5 mb-9">
        <div v-for="f in figures" :key="f.key" class="flex flex-col-reverse justify-end"><dt class="text-toned">{{ $t(`recap.${f.key}`) }}</dt><dd class="num text-3xl font-bold tracking-tight text-highlighted">{{ f.value }}</dd></div>
      </dl>
      <section v-if="readings.length" class="mb-9" aria-labelledby="measured">
        <h2 id="measured" class="text-xl font-semibold text-highlighted">{{ $t('recap.measured') }}</h2>
        <dl><div v-for="r in readings" :key="r.key" class="flex items-center justify-between gap-4 min-h-12 border-t border-default first:border-0"><dt class="text-toned">{{ $t(`recap.${r.key}`) }}</dt><dd class="num shrink-0 text-lg font-semibold text-highlighted">{{ r.value }}</dd></div></dl>
        <p v-if="measured!.heartAvg" class="text-sm text-muted">{{ $t('recap.onlyHere') }}</p>
      </section>
      <p v-else-if="measured" class="mb-9 text-toned text-pretty">{{ $t('recap.waiting') }}</p>
      <NuxtLink v-else-if="offer" to="/progressi?sezione=attivita" class="mb-9 flex items-center gap-4 min-h-18 px-4 py-2 rounded-3xl bg-(--selected) text-(--selected-text) active:brightness-95"><UIcon name="i-lucide-activity" class="size-6 shrink-0" /><span class="flex-1"><span class="block text-lg font-semibold leading-snug">{{ $t('recap.link') }}</span><span class="block">{{ $t('recap.linkText') }}</span></span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0" /></NuxtLink>
      <section v-if="tested.length" class="mb-7 rounded-3xl bg-(--selected) p-4 text-(--selected-text)" aria-labelledby="tested">
        <h2 id="tested" class="text-lg font-semibold">{{ $t('test.title') }}</h2>
        <p v-for="x in tested" :key="x.slotId" class="num mt-1 flex justify-between gap-4 text-lg"><span>{{ x.name }}</span><strong>{{ $t('sets.kg', { n: format.decimal(x.to) }) }}</strong></p>
        <p class="mt-1 text-pretty">{{ $t('test.wait') }}</p>
      </section>
      <h2 v-if="lines.length" class="text-xl font-semibold text-highlighted">{{ $t('recap.list') }}</h2>
      <p v-if="lines.some(l => l.kg)" class="mb-4 text-toned text-pretty">{{ $t('recap.how') }}</p>
      <ul>
        <li v-for="line in lines" :key="line.key" class="border-t border-default first:border-0 py-4">
          <div class="flex items-baseline justify-between gap-4">
            <h3 class="text-lg leading-snug font-semibold text-highlighted">{{ line.exercise.name }}<span v-if="line.added" class="block text-sm font-normal text-toned">{{ $t('free.added') }}</span></h3>
            <span v-if="line.kg" class="num shrink-0 text-lg font-semibold text-highlighted">{{ format.number(line.kg) }} kg</span>
          </div>
          <ul v-if="line.sets.length" class="num mt-2 flex flex-wrap gap-2">
            <li v-for="s in line.sets" :key="s.id" class="rounded-xl bg-muted px-3 py-1.5 font-medium text-highlighted">{{ format.setValues(s, line.exercise) }} {{ format.extras(s, line.exercise) }}</li>
          </ul>
          <p v-if="line.change" class="num mt-1.5 font-medium text-(--selected-text)">{{ $t('recap.versus', { change: line.change }) }}</p>
          <p v-if="!line.sets.length" class="mt-1 text-muted">{{ $t('recap.skipped') }}</p>
        </li>
      </ul>
    </main>
    <div class="sticky bottom-0 bg-default border-t border-default">
      <div class="mx-auto max-w-xl px-5 pt-3 pb-[max(1rem,var(--inset-bottom))]">
        <UButton size="xl" block to="/" :label="$t('recap.back')" />
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Conferma che l'allenamento è chiuso: un solo colpo, breve. */
.recap-check { animation: recap-in 180ms cubic-bezier(0.2, 0.8, 0.3, 1) both; }
@keyframes recap-in { from { transform: scale(0.7); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .recap-check { animation: none; } }
</style>
