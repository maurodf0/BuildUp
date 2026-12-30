<script setup lang="ts">
import { compareBest, daySlots, testResults, workoutMinutes } from '@buildup/shared'
import type { Exercise, LoggedSet } from '@buildup/shared'
import type { SessionDetail } from '~/db/repository'

const { $database } = useNuxtApp()
const { t } = useI18n()
const saveState = useSaveState()
definePageMeta({ layout: 'focus' })
const format = useFormat()
const id = useRoute().params.id as string

interface Line { key: string, exercise: Exercise, sets: LoggedSet[], change?: string, added: boolean }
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
      lines.value = [...lines.value, { key: slot.id + exerciseId, exercise, sets: done, change: describe(exercise, done, before?.sets ?? []), added: !!slot.added && !session.value.free }]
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
const volume = computed(() => Math.round(session.value?.sets.reduce((n, x) => n + [x, ...x.extra ?? []].reduce((v, y) => v + Number(y.weightKg ?? 0) * y.amount, 0), 0) ?? 0))
/** Il coach lo deve ancora confermare: qui si dice cosa è uscito, non che è già il nuovo massimale. */
const tested = computed(() => session.value ? testResults(session.value).map(r => ({ ...r, name: session.value!.snapshot.exercises.find(e => e.id === r.exerciseId)!.name })) : [])
const minutes = computed(() => (session.value && workoutMinutes(session.value)) ?? 1)
</script>

<template>
  <div class="min-h-dvh flex flex-col">
    <PageField :title="session?.snapshot.day.name ?? $t('recap.missing')">
      <template v-if="session">
        <p class="first-letter:uppercase">{{ format.day(session.startedAt) }}</p>
        <p class="num">{{ $t('recap.sets', { n: session.sets.length }, session.sets.length) }} {{ $t('recap.minutes', { n: minutes }, minutes) }}</p>
        <p v-if="volume" class="num">{{ $t('recap.volume', { n: format.number(volume) }) }}</p>
        <p class="mt-3 flex items-center gap-1.5"><UIcon :name="saveState.state === 'error' ? 'i-lucide-triangle-alert' : saveState.state === 'saving' ? 'i-lucide-loader-circle' : 'i-lucide-check'" class="size-5" />{{ saveState.label }}</p>
      </template>
    </PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8">
      <section v-if="tested.length" class="mb-7 rounded-3xl bg-(--selected) p-4 text-(--selected-text)" aria-labelledby="tested">
        <h2 id="tested" class="text-lg font-semibold">{{ $t('test.title') }}</h2>
        <p v-for="x in tested" :key="x.slotId" class="num mt-1 flex justify-between gap-4 text-lg"><span>{{ x.name }}</span><strong>{{ $t('sets.kg', { n: format.decimal(x.to) }) }}</strong></p>
        <p class="mt-1 text-pretty">{{ $t('test.wait') }}</p>
      </section>
      <ul class="space-y-7">
        <li v-for="line in lines" :key="line.key">
          <div class="flex items-baseline justify-between gap-4">
            <h2 class="text-lg leading-snug font-semibold text-highlighted">{{ line.exercise.name }}<span v-if="line.added" class="block text-sm font-normal text-toned">{{ $t('free.added') }}</span></h2>
            <span v-if="line.change" class="num shrink-0 font-semibold text-(--selected-text)">{{ line.change }}</span>
          </div>
          <ul v-if="line.sets.length" class="num mt-2 flex flex-wrap gap-2">
            <li v-for="s in line.sets" :key="s.id" class="rounded-xl bg-muted px-3 py-1.5 font-medium text-highlighted">{{ format.setValues(s, line.exercise) }} {{ format.extras(s, line.exercise) }}</li>
          </ul>
          <p v-else class="mt-1 text-muted">{{ $t('recap.skipped') }}</p>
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
