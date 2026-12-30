<script setup lang="ts">
import { addSlot, blockOf, formatClock, groupSlots, limitFor, nudgeSlots, removeSlots, ungroupSlots, updateRest, updateSlots } from '@buildup/shared'
import type { Block, Day, Exercise, Slot, SlotPatch } from '@buildup/shared'

/** Piccole modifiche dal telefono: ciò che serve in palestra. Cicli, superserie complesse e modelli restano nel pannello. */
definePageMeta({ layout: 'focus' })
const { t } = useI18n()
const format = useFormat()
const circuitText = useCircuit()
const id = String(useRoute().params.id)
const { program, exercises, days, state, error, load, change, flush, publish, live, unsaved } = useCoachPlan(id)
onMounted(load)
useTone(() => program.value?.clientId ?? undefined)
const byId = computed(() => new Map(exercises.value.map(e => [e.id, e])))
const exerciseOf = (x: string): Exercise => byId.value.get(x) ?? { id: x, name: t('coach.gone'), measure: 'reps', loaded: true, step: '2.5' }
const weeks = computed(() => [...new Set(days.value.map(d => d.week))].sort((a, b) => a - b))
const week = ref(1)
const shown = computed(() => days.value.filter(d => d.week === week.value))

const openSlot = ref<string>()
const slotDay = computed(() => days.value.find(d => d.blocks.some(b => b.slots.some(s => s.id === openSlot.value))))
const block = computed(() => slotDay.value && blockOf(slotDay.value, openSlot.value!))
const slot = computed(() => block.value?.slots.find(s => s.id === openSlot.value))
const lastOf = (s: Slot) => {
  const last = program.value?.last[s.exerciseId]
  return last && `${last.sets.map(x => format.setValues(x, exerciseOf(s.exerciseId))).join(', ')}, ${format.daysAgo(last.startedAt)}`
}
const loadOf = (s: Slot) => s.percent ? t('coach.percent', { n: format.number(s.percent) }) : s.load ? `${format.decimal(s.load)} kg` : ''
const line = (b: Block, s: Slot) => b.timer
  ? format.amount(s, exerciseOf(s.exerciseId))
  : [s.test ? t('test.short') : format.target(s, exerciseOf(s.exerciseId)), loadOf(s), b.slots.at(-1)!.id === s.id && t('plan.restLine', { time: formatClock(b.restSeconds) })].filter(Boolean).join(', ')

/* Aggiungere, oppure sostituire l'esercizio aperto tenendo serie e recupero. */
const target = ref<{ dayId: string, slotId?: string }>()
const picking = computed({ get: () => !!target.value, set: (v) => { if (!v) target.value = undefined } })
function pick(list: Exercise[]) {
  const { dayId, slotId } = target.value!
  target.value = undefined
  if (slotId) {
    // Il carico era dell'altro esercizio: tenerlo sarebbe un numero sbagliato.
    openSlot.value = undefined
    return change(updateSlots(days.value, [slotId], { exerciseId: list[0]!.id, load: undefined, alternatives: [], progression: undefined, technique: undefined }))
  }
  let next = days.value
  for (const e of list) next = addSlot(next, dayId, e.id, undefined, { ...e.measure === 'seconds' ? { target: { min: 30, max: 30 } } : {}, ...lastLoad(e) }).days
  change(next)
}
const lastLoad = (e: Exercise): SlotPatch => {
  const load = program.value?.last[e.id]?.sets.at(-1)?.weightKg
  return load ? { load } : {}
}
/** Promemoria sui limiti del cliente, come nell'editor del pannello. */
const warn = (s: Slot) => {
  const limit = limitFor(exerciseOf(s.exerciseId), program.value?.limits)
  return limit?.avoid ? t('coach.avoid') : limit ? t('coach.limit', { area: limit.areas.map(a => t(`area.${a}`).toLowerCase()).join(', ') }) : ''
}

const busy = ref(false)
async function send() {
  busy.value = true
  await publish()
  busy.value = false
}
const leaving = ref(false)
/** Uscendo si salva ciò che resta. Se non riesce si chiede: una modifica non deve sparire in silenzio. */
onBeforeRouteLeave(async () => {
  if (leaving.value) return true
  await flush()
  if (!unsaved.value) return true
  asking.value = true
  return false
})
const asking = ref(false)
async function leave() {
  leaving.value = true
  await navigateTo(program.value?.clientId ? `/coach/clienti/${program.value.clientId}` : '/coach', { replace: true })
}
const tab = (d: Day) => shown.value.indexOf(d) % 5
</script>

<template>
  <div class="min-h-dvh flex flex-col">
    <CoachHead :title="program?.name ?? ''" :back="program?.clientId ? `/coach/clienti/${program.clientId}` : '/coach'">
      <template #actions><p v-if="program" role="status" class="px-3 flex items-center gap-1.5 text-sm"><UIcon :name="unsaved ? state === 'error' || state === 'conflict' ? 'i-lucide-triangle-alert' : 'i-lucide-loader-circle' : 'i-lucide-check'" class="size-4" />{{ t(`coach.draft.${unsaved ? state === 'error' || state === 'conflict' ? 'error' : 'saving' : 'saved'}`) }}</p></template>
      <p v-if="program" class="mt-1 text-lg text-pretty">{{ live ? t('coach.live', { name: program.clientName ?? '' }) : program.publishedRev === null ? t('coach.neverLive', { name: program.clientName ?? '' }) : t('coach.stale', { name: program.clientName ?? '' }) }}</p>
    </CoachHead>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-4">
      <div v-if="state === 'failed'" role="alert"><p class="text-lg text-highlighted">{{ error }}</p><UButton class="mt-4" size="xl" block variant="soft" :label="t('coach.retry')" @click="load" /></div>
      <div v-else-if="!program" class="space-y-4" aria-busy="true"><div v-for="i in 5" :key="i" class="h-14 rounded-2xl bg-muted" /></div>
      <template v-else>
        <div v-if="weeks.length > 1" role="group" :aria-label="t('coach.weeks')" class="-mx-5 mb-5 px-5 flex gap-2 overflow-x-auto [scrollbar-width:none]"><button v-for="w in weeks" :key="w" type="button" :aria-pressed="week === w" class="num h-12 px-4 shrink-0 rounded-full font-semibold" :class="week === w ? 'bg-(--selected) text-(--selected-text)' : 'text-toned'" @click="week = w">{{ t('coach.week', { n: w }) }}</button></div>
        <section v-for="d in shown" :key="d.id" :data-tone="tab(d)" class="mb-9" :aria-label="d.name">
          <h2 class="tone-button rounded-2xl px-4 py-3 text-lg font-bold text-white">{{ d.name }}</h2>
          <ol>
            <li v-for="b in d.blocks" :key="b.id" class="border-b border-default" :class="{ 'my-2 rounded-2xl border-0 bg-(--selected)/60 px-3': b.slots.length > 1 || b.timer }">
              <p v-if="b.timer" class="num pt-2 text-sm font-medium text-(--selected-text)">{{ circuitText(b) }}</p><p v-else-if="b.slots.length > 1" class="pt-2 text-sm font-medium text-(--selected-text)">{{ t('superset') }}</p>
              <button v-for="s in b.slots" :key="s.id" type="button" class="w-full flex items-center gap-3 min-h-16 py-2.5 text-left active:brightness-95" @click="openSlot = s.id">
                <span class="flex-1 min-w-0">
                  <span class="block text-lg leading-snug font-semibold text-highlighted">{{ exerciseOf(s.exerciseId).name }}</span><span class="num block text-toned">{{ line(b, s) }}</span>
                  <span v-if="lastOf(s)" class="num block text-sm text-muted">{{ t('coach.last', { values: lastOf(s)! }) }}</span>
                  <span v-if="warn(s)" class="flex items-center gap-1.5 text-sm font-medium text-highlighted"><UIcon name="i-lucide-triangle-alert" class="size-4 shrink-0" />{{ warn(s) }}</span>
                </span>
                <UIcon name="i-lucide-sliders-horizontal" class="size-5 shrink-0 text-muted" />
              </button>
            </li>
          </ol>
          <UButton class="mt-3" size="xl" block variant="soft" icon="i-lucide-plus" :label="t('plan.addExercise')" @click="target = { dayId: d.id }" />
        </section>
      </template>
    </main>
    <div v-if="program" class="sticky bottom-0 bg-default border-t border-default">
      <div class="mx-auto max-w-xl px-5 pt-3 pb-[max(1rem,var(--inset-bottom))]">
        <p v-if="error" role="alert" class="mb-2 font-medium text-error text-pretty">{{ error }}</p>
        <UButton v-if="state === 'conflict'" size="xl" block variant="soft" :label="t('coach.reload')" @click="load" />
        <UButton v-else-if="state === 'error'" size="xl" block variant="soft" :label="t('coach.retrySave')" @click="flush" />
        <UButton v-else size="xl" block :disabled="live" :loading="busy" class="disabled:opacity-60" :label="live ? t('coach.published') : t('coach.publish', { name: program.clientName?.split(' ')[0] ?? '' })" @click="send" />
      </div>
    </div>

    <ExerciseSheet v-model:open="picking" :source="exercises" :single="!!target?.slotId" :confirm="n => target?.slotId ? t('coach.swap') : t('free.addN', { n }, n)" @pick="pick" />
    <PlanSlotSheet
      v-if="slot && slotDay && block && !picking" :key="slot.id" :slot-data="slot" :exercise="exerciseOf(slot.exerciseId)" :rest="block.restSeconds" :joined="block.slots.length > 1" :first="slotDay.blocks[0]!.slots[0]!.id === slot.id" :timed="!!block.timer" coach
      @close="openSlot = undefined" @patch="p => change(updateSlots(days, [slot!.id], p))" @rest="s => change(updateRest(days, [slot!.id], s))" @move="d => change(nudgeSlots(days, [slot!.id], d))"
      @join="v => change((v ? groupSlots : ungroupSlots)(days, [slot!.id]))" @swap="target = { dayId: slotDay!.id, slotId: slot!.id }" @remove="() => { const x = slot!.id; openSlot = undefined; change(removeSlots(days, [x])) }"
    />
    <USlideover v-model:open="asking" side="bottom" :title="t('coach.unsavedTitle')" :description="error">
      <template #footer><div class="w-full space-y-2"><UButton size="xl" block :label="t('coach.stay')" @click="asking = false" /><UButton size="xl" block color="error" variant="ghost" :label="t('coach.leaveAnyway')" @click="leave" /></div></template>
    </USlideover>
  </div>
</template>
