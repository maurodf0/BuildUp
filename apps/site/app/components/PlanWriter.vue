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
const day = computed(() => days.value[0]!)
const rows = computed(() => {
  const slots = day.value.blocks.flatMap(b => b.slots)
  const size = (n: number) => n > 30 ? n / 4 : n
  const longest = Math.max(1, ...slots.map(s => s.sets * size(s.target.max)))
  return slots.map(s => ({ ...s, name: byId.get(s.exerciseId)!.name, width: s.sets * size(s.target.max) / longest * 100, detail: `${s.sets} × ${formatTarget(s.target)}${s.load ? `, ${formatDecimal(s.load, 'it')} kg` : ''}` }))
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
  days.value = addSlot(days.value, day.value.id, found.id, undefined, { load: undefined, ...patch }).days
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
    <form class="relative" @submit.prevent="add()">
      <label for="riga" class="block mb-2 font-semibold">Prova a scrivere un esercizio, come faresti con un messaggio</label>
      <div class="flex items-center gap-2 bg-white rounded-full p-2 pl-6 has-[input:focus-visible]:outline-3 outline-offset-3 outline-white">
        <input id="riga" v-model="text" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" enterkeyhint="done" placeholder="stacco 3x5 100" maxlength="80" class="flex-1 min-w-0 h-12 bg-transparent text-xl md:text-2xl font-semibold text-(--tone-deep) placeholder:text-[#5a63a8] placeholder:font-medium focus:outline-none" aria-describedby="riga-aiuto">
        <button type="submit" class="h-12 px-5 rounded-full bg-(--tone-deep) text-white font-bold flex items-center gap-2 hover:bg-(--tone) focus-visible:outline-(--tone-deep)"><LineIcon name="plus" /><span class="max-sm:sr-only">Aggiungi</span></button>
      </div>
      <div class="mt-3 min-h-11 flex flex-wrap items-center gap-x-2 gap-y-2">
        <p v-if="problem" role="alert" class="font-medium">{{ problem }}</p>
        <template v-else-if="matches.length">
          <button v-for="m in matches" :key="m.id" type="button" class="min-h-11 px-4 rounded-full bg-white/15 hover:bg-white/25 font-medium" @click="add(text, m.id)">{{ m.name }}</button>
        </template>
        <template v-else>
          <span id="riga-aiuto">Oppure tocca:</span>
          <button v-for="h in HINTS" :key="h" type="button" class="min-h-11 px-4 rounded-full bg-white/15 hover:bg-white/25 font-medium" @click="add(h)">{{ h }}</button>
        </template>
      </div>
    </form>

    <ol class="mt-6 md:mt-8 space-y-3 md:space-y-2.5" aria-label="La tua scheda di prova">
      <li v-for="(row, i) in rows" :key="row.id" class="group grid md:grid-cols-[17rem_minmax(0,1fr)_2.75rem] md:items-center gap-x-6 gap-y-1.5 max-md:grid-cols-[minmax(0,1fr)_2.75rem]">
        <p class="leading-tight"><span class="block font-bold text-lg">{{ row.name }}</span><span class="num block">{{ row.detail }}</span></p>
        <button type="button" class="md:order-last size-11 grid place-items-center rounded-full hover:bg-white/20" :aria-label="`Togli ${row.name}`" @click="remove(row.id, row.name)"><LineIcon name="x" /></button>
        <div class="max-md:col-span-2 flex gap-1.5 compose" :style="{ 'width': `${row.width}%`, '--row': i < 3 && !touched ? i : 0 }" aria-hidden="true"><span v-for="n in row.sets" :key="n" class="flex-1 h-5 md:h-11 rounded-full bg-white" /></div>
      </li>
    </ol>
    <p v-if="!rows.length" class="mt-4 text-lg">La scheda è vuota. Scrivi il primo esercizio.</p>
    <div class="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
      <p class="num text-lg"><strong>{{ total }} serie</strong><template v-if="rows.length">, circa {{ estimateMinutes(day.blocks) }} minuti</template></p>
      <a v-if="touched && rows.length" :href="href" class="font-bold text-lg underline underline-offset-4 decoration-2 inline-flex items-center gap-2 min-h-11">Tieni questa scheda<LineIcon name="arrow-right" /></a>
      <p class="sr-only" role="status">{{ said }}</p>
    </div>
  </div>
</template>
