<script setup lang="ts">
import { compareWithLast, daySlots, isFree, plannedSets as due, formatTarget, setGroups, workoutMinutes } from '@buildup/shared'
import type { Comparison, Slot } from '@buildup/shared'

/** Un allenamento alla volta, detto a parole: cosa ha fatto, cosa era previsto, com'è andata rispetto a prima. */
const props = defineProps<{ data: ClientDetail }>()
const { t } = useI18n()
const route = useRoute()
const { longDate, shortDate, language, decimal, signed, set: setText } = useWhen()
const describeTechnique = useTechnique()

const asked = computed(() => props.data.sessions.find(s => s.id === route.query.sessione))
const session = computed(() => asked.value ?? props.data.sessions[0])
const link = (id?: string) => ({ query: { vista: 'storico', ...id ? { sessione: id } : {} } })
const monthOf = (at: number) => new Intl.DateTimeFormat(language.value, { month: 'long', year: 'numeric' }).format(at)
const day = (at: number) => new Intl.DateTimeFormat(language.value, { day: 'numeric' }).format(at)
const weekday = (at: number) => new Intl.DateTimeFormat(language.value, { weekday: 'short' }).format(at)
const months = computed(() => [...Map.groupBy(props.data.sessions, s => monthOf(s.startedAt))])

function describe(s: ClientSession) {
  const slots = daySlots(s.snapshot.day).filter(slot => !slot.added || s.sets.some(x => x.slotId === slot.id)).map((slot) => {
    const substitute = s.slots[slot.id]?.substituteId
    const exerciseId = substitute ?? slot.exerciseId
    const exercise = s.snapshot.exercises.find(e => e.id === exerciseId)
    const sets = s.sets.filter(x => x.slotId === slot.id).sort((a, b) => a.setIndex - b.setIndex)
    return {
      slot, exercise, sets, note: s.slots[slot.id]?.note, insteadOf: substitute ? s.snapshot.exercises.find(e => e.id === slot.exerciseId)?.name : undefined,
      groups: setGroups(sets), last: sets.length ? compareWithLast(props.data.sessions, s.startedAt, exerciseId) : undefined,
    }
  })
  return { slots, total: s.sets.length, planned: slots.reduce((n, x) => n + due(x.slot), 0), done: slots.reduce((n, x) => n + Math.min(x.sets.length, due(x.slot)), 0), up: slots.filter(x => x.last && x.last.change > 0).length, down: slots.filter(x => x.last && x.last.change < 0).length }
}
const report = computed(() => session.value && describe(session.value))
const minutes = computed(() => session.value && workoutMinutes(session.value))
const amount = (n: number, seconds: boolean) => t(seconds ? 'history.seconds' : 'history.reps', { n }, n)
/** "4 serie da 6 ripetizioni", oppure "3 serie: 8, 7 e 6 ripetizioni". */
const told = (amounts: number[], seconds: boolean) => {
  const sets = t('history.sets', { n: amounts.length }, amounts.length)
  if (new Set(amounts).size === 1) return t('history.done', { sets, amount: amount(amounts[0]!, seconds) })
  return t(seconds ? 'history.variedSeconds' : 'history.variedReps', { sets, list: new Intl.ListFormat(language.value, { type: 'conjunction' }).format(amounts.map(String)) })
}
const planned = (slot: Slot, seconds: boolean) => t('history.planned', { sets: t('history.sets', { n: due(slot) }, due(slot)), amount: `${formatTarget(slot.target)}${seconds ? ' s' : ''}` })
const compared = (c: Comparison, seconds: boolean) => c.kind === 'first' ? t('history.first') : c.kind === 'same' ? t('history.same') : c.kind === 'weight' ? `${signed(c.change)} kg` : `${signed(c.change)} ${seconds ? 's' : t('history.repsShort')}`
/** Mini-serie e sforzo, detti a parole sotto le serie. */
const extras = (sets: ClientSession['sets']) => sets.filter(s => s.extra?.length).map(s => t('history.extra', { n: s.setIndex + 1, sets: s.extra!.map(setText).join(', ') }))
const effort = (sets: ClientSession['sets']) => sets.some(s => typeof s.rir === 'number') ? t('history.effort', { list: sets.map(s => typeof s.rir === 'number' ? s.rir >= 4 ? '4+' : s.rir : '–').join(', ') }) : ''
const pains = computed(() => props.data.pains.filter(p => p.sessionId === session.value?.id))
</script>

<template>
  <EmptyState v-if="!session || !report" :title="t('client.noHistory')" :text="t('client.noHistoryText')" />
  <div v-else class="grid lg:grid-cols-[17rem_minmax(0,1fr)] gap-x-14">
    <nav :aria-label="t('history.all')" :class="{ 'max-lg:hidden': asked }">
      <section v-for="[month, list] in months" :key="month" class="mb-6">
        <h2 class="mb-1 font-semibold text-toned first-letter:uppercase">{{ month }}</h2>
        <NuxtLink
          v-for="s in list" :key="s.id" :to="link(s.id)" :aria-current="s.id === session.id ? 'true' : undefined"
          class="flex items-center gap-4 -mx-3 px-3 py-2 min-h-14 rounded-xl transition-colors duration-100" :class="s.id === session.id ? 'lg:bg-(--selected) lg:text-(--selected-text) max-lg:hover:bg-muted' : 'hover:bg-muted'"
        >
          <span class="num w-9 text-center leading-tight"><span class="block text-xl font-bold text-highlighted" :class="{ 'lg:text-(--selected-text)': s.id === session.id }">{{ day(s.startedAt) }}</span><span class="block text-sm">{{ weekday(s.startedAt) }}</span></span>
          <span class="flex-1 min-w-0 font-medium text-highlighted" :class="{ 'lg:text-(--selected-text)': s.id === session.id }">{{ s.snapshot.day.name }}</span>
          <UIcon name="i-lucide-chevron-right" class="lg:hidden size-5 text-muted" />
        </NuxtLink>
      </section>
    </nav>

    <article :class="{ 'max-lg:hidden': !asked }" class="max-w-3xl">
      <NuxtLink :to="link()" class="lg:hidden inline-flex items-center gap-1.5 min-h-11 font-medium text-(--selected-text)"><UIcon name="i-lucide-arrow-left" class="size-4" />{{ t('history.all') }}</NuxtLink>
      <h2 class="text-2xl font-bold tracking-tight text-highlighted">{{ session.snapshot.day.name }}</h2>
      <p class="mt-0.5 text-lg text-toned first-letter:uppercase">{{ longDate(session.startedAt) }}<template v-if="session.status === 'active'">, {{ t('session.active').toLowerCase() }}</template></p>
      <ul class="num mt-4 flex flex-wrap gap-x-7 gap-y-1.5 text-lg text-highlighted">
        <li class="flex items-center gap-2"><UIcon :name="report.done >= report.planned ? 'i-lucide-circle-check' : 'i-lucide-circle-dashed'" class="size-5" :class="report.done >= report.planned ? 'text-(--done)' : 'text-muted'" />{{ report.done >= report.planned ? t('history.allDone', { n: report.total }, report.total) : t('history.someDone', { done: report.done, planned: report.planned }) }}</li>
        <li v-if="minutes" class="flex items-center gap-2"><UIcon name="i-lucide-clock" class="size-5 text-muted" />{{ t('history.minutes', { n: minutes }, minutes) }}</li>
        <li v-if="report.up" class="flex items-center gap-2"><UIcon name="i-lucide-trending-up" class="size-5 text-(--done)" />{{ t('history.up', { n: report.up }, report.up) }}</li>
        <li v-if="report.down" class="flex items-center gap-2"><UIcon name="i-lucide-trending-down" class="size-5 text-muted" />{{ t('history.down', { n: report.down }, report.down) }}</li>
      </ul>

      <ol class="mt-7">
        <li v-for="x in report.slots" :key="x.slot.id" class="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-8 gap-y-2 border-t border-default py-5">
          <div class="min-w-0">
            <h3 class="text-lg font-semibold text-highlighted">{{ x.exercise?.name }}</h3>
            <p v-if="x.insteadOf" class="text-toned">{{ t('client.insteadOf', { name: x.insteadOf }) }}</p>
            <p v-if="x.slot.added" class="text-toned">{{ isFree(session) ? '' : t('history.free') }}</p>
            <p v-else class="num text-toned">{{ planned(x.slot, x.exercise?.measure === 'seconds') }}</p>
            <p v-if="x.slot.technique" class="num text-toned">{{ describeTechnique(x.slot.technique) }}</p>
          </div>
          <div class="num">
            <p v-if="!x.sets.length" class="text-lg text-toned">{{ t('client.skipped') }}</p>
            <p v-for="(g, i) in x.groups" :key="i" class="text-lg text-highlighted"><template v-if="g.weightKg !== null"><strong class="font-bold">{{ decimal(g.weightKg) }} kg</strong>, </template>{{ told(g.amounts, x.exercise?.measure === 'seconds') }}</p>
            <p v-for="line in extras(x.sets)" :key="line" class="text-highlighted">{{ line }}</p>
            <p v-if="effort(x.sets)" class="text-toned">{{ effort(x.sets) }}</p>
            <p v-if="x.sets.length && x.sets.length < due(x.slot)" class="font-medium text-highlighted">{{ t('history.missing', { n: due(x.slot) - x.sets.length }, due(x.slot) - x.sets.length) }}</p>
            <p v-else-if="!x.slot.added && x.sets.length > due(x.slot)" class="text-toned">{{ t('history.extraSets', { n: x.sets.length - due(x.slot) }, x.sets.length - due(x.slot)) }}</p>
            <p v-if="x.last" class="mt-0.5 flex items-center gap-1.5" :class="x.last.change > 0 ? 'font-semibold text-(--done)' : 'text-toned'">
              <UIcon v-if="x.last.change" :name="x.last.change > 0 ? 'i-lucide-arrow-up' : 'i-lucide-arrow-down'" class="size-4" />{{ compared(x.last, x.exercise?.measure === 'seconds') }}<template v-if="x.last.at">, {{ t('history.since', { date: shortDate(x.last.at) }) }}</template>
            </p>
          </div>
          <p v-for="p in pains.filter(y => y.exerciseId === x.exercise?.id)" :key="p.id" class="sm:col-span-2 flex items-start gap-2 text-highlighted"><UIcon name="i-lucide-bandage" class="mt-1 size-4 shrink-0" />{{ t('history.pain', { area: t(`area.${p.area}`), level: t(`start.level.${p.level}`) }) }}<template v-if="p.note">: {{ p.note }}</template></p>
          <p v-if="x.note" class="sm:col-span-2 text-highlighted"><span class="font-semibold">{{ t('history.note') }}</span> {{ x.note }}</p>
        </li>
      </ol>
    </article>
  </div>
</template>
