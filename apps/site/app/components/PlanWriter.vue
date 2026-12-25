<script setup lang="ts">
import { addDay, addSlot, estimateMinutes, formatDecimal, formatTarget, parseQuickAdd, removeSlots, searchExercises } from '@buildup/shared'
import type { Day } from '@buildup/shared'
import { baseExercises } from '@buildup/shared/library'

/** Lo stesso editor del pannello: stessa grammatica, stessa libreria, stessi calcoli. */
const { draft, href } = useSignUp()
const START = [['Squat con bilanciere', 4, 6, '80'], ['Panca piana con bilanciere', 4, 8, '60'], ['Rematore con bilanciere', 3, 10, '47.5']] as const
const HINTS = ['lento avanti 3x8-10', 'curl 3x12 12,5']
const byId = new Map(baseExercises.map(e => [e.id, e]))

// Gli id nascono nel browser: la pagina è già scritta su disco e non deve cambiare al caricamento.
const days = shallowRef<Day[]>([{ id: 'giorno', name: 'Giorno 1', week: 1, estimatedMinutes: 1, blocks: START.map(([name, sets, reps, load], i) => ({
  id: `b${i}`, restSeconds: 120, slots: [{ id: `s${i}`, exerciseId: baseExercises.find(e => e.name === name)!.id, sets, target: { min: reps, max: reps }, load, alternatives: [] }],
})) }])
const text = ref('')
const playing = ref(false)
const problem = ref('')
const said = ref('')
const touched = ref(false)
/** L'ultima riga scritta: l'unica colorata. */
const fresh = ref('')
/** Serie già registrate sul telefono, per esercizio. */
const done = ref<Record<string, number>>({ s0: 4, s1: 1 })
const day = computed(() => days.value[0]!)
const rows = computed(() => {
  const slots = day.value.blocks.flatMap(b => b.slots)
  const size = (n: number) => n > 30 ? n / 4 : n
  const longest = Math.max(1, ...slots.map(s => s.sets * size(s.target.max)))
  return slots.map(s => ({ ...s, name: byId.get(s.exerciseId)!.name, width: s.sets * size(s.target.max) / longest * 100, done: Math.min(s.sets, done.value[s.id] ?? 0), target: `${s.sets} × ${formatTarget(s.target)}`, weight: s.load ? `${formatDecimal(s.load, 'it')} kg` : '' }))
})
const total = computed(() => rows.value.reduce((n, r) => n + r.sets, 0))
const registered = computed(() => rows.value.reduce((n, r) => n + r.done, 0))
const register = (id: string) => { done.value = { ...done.value, [id]: (done.value[id] ?? 0) + 1 } }
const matches = computed(() => { if (playing.value) return []; const { query } = parseQuickAdd(text.value); return query.length > 1 ? searchExercises(baseExercises, query).slice(0, 4) : [] })

function keep() {
  touched.value = true
  draft.value = rows.value.length ? { name: 'La mia prima scheda', exercises: [], days: days.value.map(d => ({ ...d, estimatedMinutes: estimateMinutes(d.blocks) })) } : null
}
function add(line = text.value, exact?: string) {
  const { query, patch } = parseQuickAdd(line)
  if (!query) return
  const found = exact ? byId.get(exact) : searchExercises(baseExercises, query)[0]
  if (!found) {
    problem.value = `"${query}" non è tra i ${baseExercises.length} esercizi di base. Nel pannello lo crei in un attimo; qui prova con squat, panca o curl.`
    return
  }
  if (rows.value.length >= 8) {
    problem.value = 'Per la prova bastano 8 esercizi: nel pannello non c\'è questo limite.'
    return
  }
  if (!days.value.length) days.value = addDay([], 1)
  const added = addSlot(days.value, day.value.id, found.id, undefined, { load: undefined, ...patch })
  days.value = added.days
  fresh.value = added.slotId
  text.value = ''
  problem.value = ''
  if (playing.value) return
  said.value = `Aggiunto ${found.name}`
  keep()
}
function remove(id: string, name: string) {
  days.value = removeSlots(days.value, [id])
  said.value = `Tolto ${name}`
  keep()
}

/**
 * Una dimostrazione di quattro secondi, una volta sola: una serie dal telefono, una riga dal coach, un'altra serie.
 * Si ferma appena il visitatore tocca qualcosa, e non parte per chi preferisce meno movimento.
 */
const EXAMPLE = 'stacco 3x5 100'
const stage = useTemplateRef<HTMLElement>('stage')
let timers: ReturnType<typeof setTimeout>[] = []
function stop() {
  timers.forEach(clearTimeout)
  timers = []
  if (playing.value) text.value = ''
  playing.value = false
}
onMounted(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || stage.value?.contains(document.activeElement)) return
  playing.value = true
  const at = (ms: number, run: () => void) => timers.push(setTimeout(run, ms))
  at(900, () => register('s1'))
  for (let i = 1; i <= EXAMPLE.length; i++) at(1500 + i * 60, () => { text.value = EXAMPLE.slice(0, i) })
  at(2800, () => add())
  at(3700, () => register('s1'))
  at(3900, stop)
})
onBeforeUnmount(stop)
</script>

<template>
  <div ref="stage" class="grid lg:grid-cols-[minmax(0,1fr)_23rem] gap-x-16 gap-y-12 items-start" @pointerdown="stop" @focusin="stop">
    <div class="lg:self-end"><slot /></div>
    <LivePhone class="lg:col-start-2 lg:row-start-1 lg:row-span-2 lg:self-center" :rows="rows" @register="register" @restart="done = {}" />
    <div>
      <div class="border-t-2 border-ink">
        <div class="flex flex-wrap items-baseline justify-between gap-x-6 py-3 border-b border-line">
          <h2 class="font-bold text-ink text-lg">La tua scheda, giorno 1</h2>
          <p class="num text-quiet">{{ registered }} serie fatte su {{ total }}</p>
        </div>
        <ol aria-label="La tua scheda di prova">
          <li v-for="row in rows" :key="row.id" class="num grid grid-cols-[minmax(0,1fr)_3.75rem_4.25rem_2.75rem] gap-y-0 md:grid-cols-[minmax(0,13rem)_4rem_5rem_minmax(0,1fr)_2.75rem] xl:grid-cols-[minmax(0,16rem)_4.5rem_5rem_minmax(0,1fr)_2.75rem] items-center gap-x-2 md:gap-x-5 min-h-14 max-md:py-2 border-b border-line">
            <span class="font-semibold text-ink text-lg leading-tight">{{ row.name }}</span>
            <span class="text-lg">{{ row.target }}</span>
            <span class="text-lg">{{ row.weight }}</span>
            <span class="max-md:order-last max-md:col-span-full max-md:mt-2 flex gap-1" :class="{ compose: row.id === fresh }" :style="{ width: `${row.width}%` }" aria-hidden="true"><span v-for="n in row.sets" :key="n" class="flex-1 h-2.5 md:h-5 rounded-full transition-colors duration-150" :class="n <= row.done ? 'bg-(--mark)' : 'bg-(--empty)'" /></span>
            <button type="button" class="size-11 grid place-items-center rounded-full text-quiet hover:bg-soft hover:text-ink" :aria-label="`Togli ${row.name}`" @click="remove(row.id, row.name)"><LineIcon name="x" /></button>
          </li>
        </ol>
        <!-- La riga successiva della scheda: si scrive qui, come in un foglio. -->
        <form class="flex items-center gap-3 border-b-2 border-(--mark) min-h-18" @submit.prevent="add()">
          <label for="riga" class="sr-only">Scrivi il prossimo esercizio</label>
          <input id="riga" v-model="text" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" placeholder="Continua tu: stacco 3x5 100" maxlength="80" class="flex-1 min-w-0 h-14 bg-transparent text-xl font-semibold text-ink placeholder:text-quiet placeholder:font-normal focus:outline-none caret-(--mark)" aria-describedby="riga-aiuto">
          <button type="submit" class="pill pill-ink min-h-11 px-5"><LineIcon name="plus" /><span class="max-sm:sr-only">Aggiungi</span></button>
        </form>
      </div>
      <div class="mt-3 min-h-12 flex flex-wrap items-center gap-2">
        <p v-if="problem" role="alert" class="font-medium text-ink">{{ problem }}</p>
        <template v-else-if="matches.length">
          <button v-for="m in matches" :key="m.id" type="button" class="min-h-11 px-4 rounded-full bg-soft hover:bg-line text-ink font-medium" @click="add(text, m.id)">{{ m.name }}</button>
        </template>
        <a v-else-if="touched && rows.length" :href="href" class="min-h-11 inline-flex items-center gap-2 font-semibold text-(--mark) underline underline-offset-4 decoration-2">Tieni questa scheda, la ritrovi nel pannello<LineIcon name="arrow-right" /></a>
        <template v-else>
          <span id="riga-aiuto" class="text-quiet">Oppure tocca</span>
          <button v-for="h in HINTS" :key="h" type="button" class="min-h-11 px-4 rounded-full bg-soft hover:bg-line text-ink font-medium" @click="add(h)">{{ h }}</button>
        </template>
      </div>
      <p class="sr-only" role="status">{{ said }}</p>
    </div>
  </div>
</template>
