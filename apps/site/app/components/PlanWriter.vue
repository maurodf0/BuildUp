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
const problem = ref('')
const said = ref('')
const touched = ref(false)
/** L'ultima riga scritta: l'unica colorata. */
const fresh = ref('')
const day = computed(() => days.value[0]!)
const rows = computed(() => {
  const slots = day.value.blocks.flatMap(b => b.slots)
  const size = (n: number) => n > 30 ? n / 4 : n
  const longest = Math.max(1, ...slots.map(s => s.sets * size(s.target.max)))
  return slots.map(s => ({ ...s, name: byId.get(s.exerciseId)!.name, width: s.sets * size(s.target.max) / longest * 100, target: `${s.sets} × ${formatTarget(s.target)}`, weight: s.load ? `${formatDecimal(s.load, 'it')} kg` : '' }))
})
const total = computed(() => rows.value.reduce((n, r) => n + r.sets, 0))
const matches = computed(() => { const { query } = parseQuickAdd(text.value); return query.length > 1 ? searchExercises(baseExercises, query).slice(0, 4) : [] })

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
  said.value = `Aggiunto ${found.name}`
  keep()
}
function remove(id: string, name: string) {
  days.value = removeSlots(days.value, [id])
  said.value = `Tolto ${name}`
  keep()
}
</script>

<template>
  <div>
    <div class="border-t-2 border-ink">
      <div class="flex flex-wrap items-baseline justify-between gap-x-6 py-3 border-b border-line">
        <h3 class="font-bold text-ink text-lg">Giorno 1</h3>
        <p class="num text-quiet">{{ total }} serie<template v-if="rows.length">, circa {{ estimateMinutes(day.blocks) }} minuti</template></p>
      </div>
      <ol aria-label="La tua scheda di prova">
        <li v-for="row in rows" :key="row.id" class="num grid grid-cols-[minmax(0,1fr)_3.75rem_4.25rem_2.75rem] gap-y-0 md:grid-cols-[minmax(0,13rem)_4rem_5rem_minmax(0,1fr)_2.75rem] lg:grid-cols-[minmax(0,19rem)_6rem_6rem_minmax(0,1fr)_2.75rem] items-center gap-x-2 md:gap-x-5 lg:gap-x-6 min-h-16 max-md:py-2 border-b border-line">
          <span class="font-semibold text-ink text-lg leading-tight">{{ row.name }}</span>
          <span class="text-lg">{{ row.target }}</span>
          <span class="text-lg">{{ row.weight }}</span>
          <span class="max-md:order-last max-md:col-span-full max-md:mt-2 flex gap-1" :class="{ compose: row.id === fresh }" :style="{ width: `${row.width}%` }" aria-hidden="true"><span v-for="n in row.sets" :key="n" class="flex-1 h-3 md:h-6 rounded-full" :class="row.id === fresh ? 'bg-(--mark)' : 'bg-ink'" /></span>
          <button type="button" class="size-11 grid place-items-center rounded-full text-quiet hover:bg-soft hover:text-ink" :aria-label="`Togli ${row.name}`" @click="remove(row.id, row.name)"><LineIcon name="x" /></button>
        </li>
      </ol>
      <!-- La riga successiva della scheda: si scrive qui, come in un foglio. -->
      <form class="flex items-center gap-3 border-b-2 border-(--mark) min-h-18" @submit.prevent="add()">
        <label for="riga" class="sr-only">Scrivi il prossimo esercizio</label>
        <input id="riga" v-model="text" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" placeholder="Continua tu: stacco 3x5 100" maxlength="80" class="flex-1 min-w-0 h-14 bg-transparent text-xl md:text-2xl font-semibold text-ink placeholder:text-quiet placeholder:font-normal focus:outline-none caret-(--mark)" aria-describedby="riga-aiuto">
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
</template>
