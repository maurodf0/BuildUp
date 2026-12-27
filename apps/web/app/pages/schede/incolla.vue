<script setup lang="ts">
import { formatTarget, matchExercise, parsePaste, pasteToDays } from '@buildup/shared'
import type { ExerciseMatch, PastedRow } from '@buildup/shared'

/** Da testo copiato a scheda. Nulla si salva finché il coach non ha visto cosa è stato riconosciuto. */
const MAX = 60_000
const { t } = useI18n()
const route = useRoute()
const { exercises, refresh } = useExercises()
const { decimal } = useWhen()
const { attempt } = useErrors()
const clientId = computed(() => typeof route.query.cliente === 'string' ? route.query.cliente : null)
const { data: clients } = useFetch<{ id: string, name: string }[]>('/api/v1/clients', { key: 'clients', default: () => [] })
const client = computed(() => clients.value.find(c => c.id === clientId.value))
useState<string>('nav-section').value = clientId.value ? '/clienti' : '/schede'

const text = ref('')
const name = ref('')
/** Scelte del coach per nome scritto: un id, "new" o "skip". */
const choices = reactive(new Map<string, string>())
const keyOf = (query: string) => query.trim().toLowerCase()

const matches = new Map<string, ExerciseMatch<LibraryExercise>>()
watch(exercises, () => matches.clear())
function matchOf(query: string) {
  const key = keyOf(query)
  if (!matches.has(key)) matches.set(key, matchExercise(exercises.value, query))
  return matches.get(key)!
}
const tooLong = computed(() => text.value.length > MAX)
const parsed = computed(() => tooLong.value || !exercises.value.length ? { title: '', days: [], ignored: [] } : parsePaste(text.value, q => matchOf(q).sure))
const rows = computed(() => parsed.value.days.flatMap(d => d.rows))
const choiceOf = (query: string) => choices.get(keyOf(query)) ?? matchOf(query).best?.id ?? 'new'
/** Nomi distinti non riconosciuti con certezza, nell'ordine in cui compaiono. */
const unsure = computed(() => [...new Map(rows.value.filter(r => !matchOf(r.query).sure).map(r => [keyOf(r.query), r.query])).values()])
const byId = computed(() => new Map(exercises.value.map(e => [e.id, e])))
const labelOf = (row: PastedRow) => { const c = choiceOf(row.query); return c === 'new' || c === 'skip' ? row.query : byId.value.get(c)?.name ?? row.query }
const optionsFor = (query: string) => {
  const m = matchOf(query)
  const near = [m.best, ...m.others].filter(e => !!e)
  const item = (e: LibraryExercise) => ({ label: e.name, value: e.id })
  return [
    ...near.length ? [near.map(item)] : [],
    [{ label: t('paste.createNew', { name: query }), value: 'new', icon: 'i-lucide-plus' }, { label: t('paste.skip'), value: 'skip', icon: 'i-lucide-ban' }],
    exercises.value.filter(e => !near.includes(e)).map(item),
  ]
}
const describe = (r: PastedRow) => [`${r.sets} × ${formatTarget(r.target)}${r.seconds ? ' s' : ''}`, r.load ? `${decimal(r.load)} kg` : '', r.rir !== undefined ? `RIR ${r.rir}` : r.rpe !== undefined ? `RPE ${decimal(String(r.rpe))}` : '', r.restSeconds !== undefined ? `${r.restSeconds} s` : ''].filter(Boolean).join(' · ')
const importable = computed(() => rows.value.filter(r => choiceOf(r.query) !== 'skip').length)
const weeks = computed(() => new Set(parsed.value.days.map(d => d.week)).size)

const busy = ref(false)
async function create() {
  busy.value = true
  await attempt(async () => {
    const added = new Map<string, { id: string, name: string, measure: 'reps' | 'seconds' }>()
    const days = pasteToDays(parsed.value, (row) => {
      const choice = choiceOf(row.query)
      if (choice === 'skip') return undefined
      const known = byId.value.get(choice)
      if (known) return known
      const key = keyOf(row.query)
      if (!added.has(key)) added.set(key, { id: `nuovo:${added.size}`, name: row.query.charAt(0).toUpperCase() + row.query.slice(1), measure: row.seconds ? 'seconds' : 'reps' })
      return { ...added.get(key)!, loaded: true }
    })
    const { id } = await $fetch<{ id: string }>('/api/v1/programs', { method: 'POST', body: { name: name.value.trim() || parsed.value.title || t('templates.untitled'), clientId: client.value?.id ?? null, days, newExercises: [...added.values()] } })
    if (added.size) await refresh()
    await navigateTo(`/schede/${id}`)
  })
  busy.value = false
}
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-12">
    <PageHead :title="t('paste.title')">
      <UButton icon="i-lucide-check" :disabled="!importable" :loading="busy" @click="create">{{ t('paste.create') }}</UButton>
    </PageHead>
    <p class="max-w-prose text-muted">{{ t('paste.text') }}</p>
    <p v-if="client" class="mt-1 font-medium text-highlighted">{{ t('paste.for', { name: client.name }) }}</p>

    <div class="mt-6 grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] gap-x-10 gap-y-8 items-start">
      <div class="lg:sticky lg:top-6">
        <div class="flex items-center justify-between gap-3 mb-1.5">
          <label for="testo" class="text-sm font-medium">{{ t('paste.input') }}</label>
          <UButton v-if="text" size="sm" variant="ghost" color="neutral" @click="text = ''; choices.clear()">{{ t('paste.clear') }}</UButton>
          <UButton v-else size="sm" variant="ghost" @click="text = t('paste.sample')">{{ t('paste.example') }}</UButton>
        </div>
        <textarea
          id="testo" v-model="text" spellcheck="false" autocomplete="off" :placeholder="t('paste.placeholder')" :aria-invalid="tooLong" aria-describedby="esito"
          class="num block w-full h-72 lg:h-[calc(100dvh-19rem)] min-h-60 resize-y rounded-xl bg-(--ui-bg-elevated) ring ring-(--ui-border-accented) p-4 leading-relaxed text-highlighted placeholder:text-muted focus:outline-2 outline-primary"
        />
      </div>

      <section :aria-label="t('templates.untitled')" class="min-w-0">
        <p id="esito" role="status" class="sr-only">{{ text ? t('paste.found', { days: t('paste.days', parsed.days.length), exercises: t('paste.exercises', rows.length) }) : '' }}</p>
        <div v-if="!rows.length" class="py-6 max-w-prose">
          <p class="text-lg font-semibold text-highlighted" :class="{ 'text-error': tooLong }">{{ t(tooLong ? 'paste.tooLong' : text.trim() ? 'paste.nothing' : 'paste.waiting') }}</p>
          <p v-if="!text.trim()" class="mt-1 text-muted">{{ t('paste.waitingText') }}</p>
        </div>
        <template v-else>
          <div class="flex flex-wrap items-end gap-4 pb-6">
            <UFormField :label="t('paste.name')" class="flex-1 min-w-56"><UInput v-model="name" :placeholder="parsed.title || t('templates.untitled')" maxlength="120" class="w-full" size="lg" /></UFormField>
            <p class="num pb-2 text-muted">{{ t('paste.found', { days: t('paste.days', parsed.days.length), exercises: t('paste.exercises', rows.length) }) }}</p>
          </div>

          <div v-if="unsure.length" class="mb-8 rounded-2xl bg-(--rest)/18 dark:bg-(--rest)/14 p-5">
            <h2 class="text-lg font-semibold text-highlighted">{{ t('paste.check') }}</h2>
            <p class="text-sm text-toned">{{ t('paste.checkText') }}</p>
            <ul class="mt-4 space-y-4">
              <li v-for="query in unsure" :key="query" class="grid sm:grid-cols-2 gap-x-5 gap-y-1.5 sm:items-center">
                <span class="min-w-0"><span class="block font-medium text-highlighted break-words">{{ query }}</span><span class="block text-sm text-toned">{{ choices.has(keyOf(query)) ? '' : t(matchOf(query).best ? 'paste.guess' : 'paste.none') }}</span></span>
                <USelectMenu :model-value="choiceOf(query)" value-key="value" :items="optionsFor(query)" :aria-label="t('paste.choose', { name: query })" class="w-full" @update:model-value="choices.set(keyOf(query), $event)" />
              </li>
            </ul>
          </div>
          <p v-else class="mb-6 flex items-center gap-2 font-medium text-(--done)"><UIcon name="i-lucide-circle-check" class="size-5" />{{ t('paste.allSure') }}</p>

          <div v-for="(day, d) in parsed.days" :key="d" class="mb-7">
            <h2 class="text-lg font-semibold text-highlighted">{{ day.name }}<span v-if="weeks > 1" class="ml-2 text-sm font-normal text-muted">{{ t('paste.week', { n: day.week }) }}</span></h2>
            <ol class="mt-1">
              <li v-for="(r, i) in day.rows" :key="i" class="relative py-2.5 border-b border-default" :class="{ 'pl-4': r.group !== null, 'opacity-60': choiceOf(r.query) === 'skip' }">
                <span v-if="r.group !== null" class="absolute left-0 inset-y-0 w-1 bg-primary" :class="{ 'rounded-t-full': day.rows[i - 1]?.group !== r.group, 'rounded-b-full': day.rows[i + 1]?.group !== r.group }" />
                <div class="flex flex-wrap items-baseline justify-between gap-x-5">
                  <span class="font-medium text-highlighted">{{ labelOf(r) }}<span v-if="r.group !== null" class="sr-only">, {{ t('paste.superset') }}</span></span>
                  <span class="num text-toned">{{ choiceOf(r.query) === 'skip' ? t('paste.skipped') : r.assumed ? '' : describe(r) }}</span>
                </div>
                <p v-if="r.assumed && choiceOf(r.query) !== 'skip'" class="mt-0.5 flex gap-1.5 text-sm text-toned"><UIcon name="i-lucide-triangle-alert" class="size-4 mt-0.5 shrink-0" />{{ t('paste.assumed', { value: describe(r) }) }}</p>
                <p v-if="r.note || r.tempo" class="mt-0.5 text-sm text-muted">{{ [r.tempo, r.note].filter(Boolean).join('. ') }}</p>
              </li>
            </ol>
          </div>

          <details v-if="parsed.ignored.length" class="text-sm">
            <summary class="cursor-pointer min-h-10 content-center font-medium text-toned">{{ t('paste.ignored', parsed.ignored.length) }}</summary>
            <p class="text-muted">{{ t('paste.ignoredText') }}</p>
            <ul class="mt-2 space-y-1 text-toned"><li v-for="(line, i) in parsed.ignored" :key="i" class="break-words">{{ line }}</li></ul>
          </details>
        </template>
      </section>
    </div>
  </div>
</template>
