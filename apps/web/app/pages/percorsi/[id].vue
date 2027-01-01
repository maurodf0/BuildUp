<script setup lang="ts">
import { HABITS, newId, PHASE_KINDS, pathInputSchema, pathSteps } from '@buildup/shared'
import type { Habit, PathContent, PathInput, PhaseKind } from '@buildup/shared'
import { useDebounceFn, useEventListener } from '@vueuse/core'

const { t } = useI18n()
const id = String(useRoute().params.id)
const { attempt } = useErrors()
const { data, error, status, refresh } = useFetch<PathInput & { id: string }>(`/api/v1/paths/${id}`, { key: `path-${id}`, getCachedData: () => undefined })
const { data: programs } = useFetch<{ id: string, name: string, days: number }[]>('/api/v1/programs', { key: 'templates', default: () => [] })
const { data: checks } = useFetch<{ id: string, name: string }[]>('/api/v1/check-templates', { key: 'check-templates', default: () => [] })
const form = ref<PathInput>()
watch(data, (d) => { if (d && !form.value) form.value = { name: d.name, note: d.note, weeks: d.weeks, content: structuredClone(toRaw(d.content)) } }, { immediate: true })

const parsed = computed(() => form.value ? pathInputSchema.safeParse(form.value) : undefined)
/** Il primo problema, in parole. Finché c'è, l'ultima versione valida resta al sicuro sul server. */
const problem = computed(() => {
  const issue = parsed.value?.error?.issues[0]
  if (!issue) return ''
  const where = issue.path.join('.')
  return t(where === 'name' ? 'path.wrong.name' : where === 'weeks' ? 'path.wrong.weeks' : where === 'content.programs' ? 'path.wrong.twice' : where === 'content.phases' ? 'path.wrong.phases' : where.endsWith('.week') ? 'path.wrong.week' : 'error.invalid_input')
})
const state = ref<'saved' | 'saving' | 'error'>('saved')
let saved = ''
/** Un salvataggio alla volta: se nel frattempo si scrive ancora, ne parte un altro subito dopo. */
let running = false
async function save() {
  const body = parsed.value?.data
  if (running || !body || JSON.stringify(body) === saved) { if (!running && parsed.value?.success && state.value === 'saving') state.value = 'saved'; return }
  running = true
  const text = JSON.stringify(body)
  const ok = await attempt(() => $fetch(`/api/v1/paths/${id}` as string, { method: 'PUT', body }))
  running = false
  if (ok) { saved = text; await (JSON.stringify(parsed.value?.data) === saved ? undefined : save()) }
  state.value = ok ? 'saved' : 'error'
}
const push = useDebounceFn(save, 600)
watch(form, (now, before) => {
  if (!before) { saved = JSON.stringify(parsed.value?.data); return }
  state.value = 'saving'
  void push()
}, { deep: true })
onBeforeUnmount(save)
useEventListener('beforeunload', (e: BeforeUnloadEvent) => { if (state.value !== 'saved') e.preventDefault() })

const weekItems = computed(() => Array.from({ length: Math.max(1, form.value?.weeks || 1) }, (_, i) => ({ value: i + 1, label: t('path.weekN', { n: i + 1 }) })))
type Key = 'programs' | 'checks' | 'phases'
const drop = (key: Key, rowId: string) => { const c = form.value!.content as unknown as Record<Key, { id: string }[]>; c[key] = c[key].filter(x => x.id !== rowId) }
const order = () => { for (const key of ['programs', 'checks'] as const) form.value!.content[key].sort((a, b) => a.week - b.week) }
function addProgram() {
  const taken = form.value!.content.programs.map(p => p.week)
  const next = taken.length ? Math.min(form.value!.weeks, Math.max(...taken) + 4) : 1
  form.value!.content.programs.push({ id: newId(), week: weekItems.value.map(w => w.value).find(w => w >= next && !taken.includes(w)) ?? weekItems.value.map(w => w.value).find(w => !taken.includes(w)) ?? 1, templateId: programs.value[0]!.id })
}
const addCheck = () => form.value!.content.checks.push({ id: newId(), week: 1, templateId: checks.value[0]!.id, everyWeeks: 2 })
const phaseWeeks = computed(() => form.value!.content.phases.reduce((n, p) => n + p.weeks, 0))
const addPhase = () => form.value!.content.phases.push({ id: newId(), kind: 'volume' as PhaseKind, weeks: Math.min(4, Math.max(1, form.value!.weeks - phaseWeeks.value)), note: '' })
const items = (list: { id: string, name: string }[], current: string) => [...list.map(x => ({ value: x.id, label: x.name })), ...list.some(x => x.id === current) ? [] : [{ value: current, label: t('path.deleted') }]]

const UNIT: Record<Habit, number> = { steps: 1, sleep: 60, water: 1000 }
const habit = (h: Habit) => { const v = form.value!.content.habits?.[h]; return v ? v / UNIT[h] : undefined }
function setHabit(h: Habit, value: unknown) {
  const next = { steps: null, sleep: null, water: null, ...form.value!.content.habits, [h]: Number(value) ? Math.round(Number(value) * UNIT[h]) : null } as NonNullable<PathContent['habits']>
  form.value!.content.habits = HABITS.every(x => next[x] === null) ? null : next
}
/** Il percorso intero in una riga: ogni scheda larga quanto dura, sotto i check. */
const steps = computed(() => form.value && parsed.value?.success ? pathSteps(form.value, '2026-01-05') : [])
const spans = computed(() => {
  const list = steps.value.filter(s => s.kind === 'program')
  const first = list[0]?.week ?? 1
  return [...first > 1 ? [{ key: 'vuoto', week: 1, weeks: first - 1, name: '' }] : [], ...list.map((s, i) => ({ key: s.key, week: s.week, weeks: (list[i + 1]?.week ?? form.value!.weeks + 1) - s.week, name: programs.value.find(p => p.id === s.templateId)?.name ?? '' }))]
})
const checkWeeks = computed(() => new Set(steps.value.filter(s => s.kind === 'check').map(s => s.week)))
const assigning = ref(false)
const empty = computed(() => !form.value || (!form.value.content.programs.length && !form.value.content.checks.length && !form.value.content.habits && !form.value.content.weeklyWorkouts))
const row = 'flex flex-wrap items-center gap-2 border-t border-default py-2.5'
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-14 max-w-5xl">
    <NuxtLink to="/percorsi" class="mt-6 inline-flex items-center gap-1.5 min-h-8 font-medium text-toned hover:underline underline-offset-4"><UIcon name="i-lucide-arrow-left" class="size-4" />{{ t('path.title') }}</NuxtLink>
    <PageState :pending="status === 'pending'" :error="error" :has-data="!!form" @retry="refresh()">
      <template v-if="form">
        <header class="mt-2 mb-8 flex flex-wrap items-center justify-between gap-3">
          <h1 class="sr-only">{{ form.name }}</h1>
          <input v-model="form.name" maxlength="120" :aria-label="t('path.name')" class="min-w-0 flex-1 basis-72 -mx-2 rounded-lg px-2 py-1 text-2xl font-bold tracking-tight text-highlighted hover:bg-muted">
          <div class="flex items-center gap-4"><SaveStatus :state="problem ? 'error' : state" :label="problem ? t('path.notSaved') : t(`save.${state}`)" /><UButton :disabled="empty || !!problem || state !== 'saved'" @click="assigning = true">{{ t('templates.assignAction') }}</UButton></div>
        </header>
        <p v-if="problem" role="alert" class="mb-6 flex gap-2 font-medium text-error"><UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-5 shrink-0" />{{ problem }}</p>

        <section v-if="spans.length" class="mb-10" aria-hidden="true">
          <div class="flex gap-0.5"><div v-for="(s, i) in spans" :key="s.key" :data-tone="i % 5" class="min-w-0" :style="{ flexGrow: s.weeks, flexBasis: 0 }"><span class="block h-9 rounded-md" :class="s.name ? 'tone-button' : 'bg-accented'" /><span class="mt-1.5 block truncate text-sm font-medium text-highlighted max-sm:hidden">{{ s.name || t('path.gap') }}</span></div></div>
          <div class="mt-2 flex gap-0.5"><span v-for="w in form.weeks" :key="w" class="grid h-5 min-w-0 flex-1 place-items-center"><UIcon v-if="checkWeeks.has(w)" name="i-lucide-clipboard-check" class="size-4 text-(--selected-text)" /><span v-else class="size-1 rounded-full bg-accented" /></span></div>
        </section>

        <div class="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <UFormField :label="t('path.weeks')"><UInput v-model.number="form.weeks" type="number" min="1" max="52" class="num w-full" /></UFormField>
          <UFormField :label="t('path.note')" :hint="t('state.optional')"><UInput v-model="form.note" maxlength="1000" class="w-full" /></UFormField>
        </div>

        <section class="mt-10" aria-labelledby="p-programs">
          <h2 id="p-programs" class="text-lg font-semibold text-highlighted">{{ t('path.programs') }}</h2>
          <p class="mb-2 text-toned text-pretty">{{ t('path.programsText') }}</p>
          <ol>
            <li v-for="(p, i) in form.content.programs" :key="p.id" :class="row">
              <USelect v-model="p.week" :items="weekItems" :aria-label="t('path.weekOf', { n: i + 1 })" class="num w-40 max-sm:flex-1" @update:model-value="order()" />
              <USelect v-model="p.templateId" :items="items(programs, p.templateId)" :aria-label="t('path.programOf', { n: i + 1 })" class="flex-1 min-w-56" />
              <UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" :aria-label="t('path.removeProgram', { n: i + 1 })" @click="drop('programs', p.id)" />
            </li>
          </ol>
          <p v-if="!programs.length" class="text-muted">{{ t('path.noTemplates') }} <NuxtLink to="/schede" class="font-semibold text-(--selected-text) underline underline-offset-4">{{ t('templates.add') }}</NuxtLink></p>
          <UButton v-else-if="form.content.programs.length < 20" variant="soft" icon="i-lucide-plus" class="mt-2" @click="addProgram">{{ t('path.addProgram') }}</UButton>
        </section>

        <section class="mt-10" aria-labelledby="p-checks">
          <h2 id="p-checks" class="text-lg font-semibold text-highlighted">{{ t('nav.checks') }}</h2>
          <p class="mb-2 text-toned text-pretty">{{ t('path.checksText') }}</p>
          <ol>
            <li v-for="(c, i) in form.content.checks" :key="c.id" :class="row">
              <USelect v-model="c.week" :items="weekItems" :aria-label="t('path.checkWeekOf', { n: i + 1 })" class="num w-40 max-sm:flex-1" @update:model-value="order()" />
              <USelect v-model="c.templateId" :items="items(checks, c.templateId)" :aria-label="t('path.checkOf', { n: i + 1 })" class="flex-1 min-w-48" />
              <USelect :model-value="c.everyWeeks ?? 0" :items="[0, 1, 2, 4].map(n => ({ value: n, label: t(`checks.every.${n * 7}`) }))" :aria-label="t('path.repeatOf', { n: i + 1 })" class="w-48 max-sm:flex-1" @update:model-value="v => { c.everyWeeks = Number(v) || null }" />
              <UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" :aria-label="t('path.removeCheck', { n: i + 1 })" @click="drop('checks', c.id)" />
            </li>
          </ol>
          <p v-if="!checks.length" class="text-muted">{{ t('path.noChecks') }} <NuxtLink to="/check" class="font-semibold text-(--selected-text) underline underline-offset-4">{{ t('checks.add') }}</NuxtLink></p>
          <UButton v-else-if="form.content.checks.length < 10" variant="soft" icon="i-lucide-plus" class="mt-2" @click="addCheck">{{ t('path.addCheck') }}</UButton>
        </section>

        <section class="mt-10" aria-labelledby="p-goals">
          <h2 id="p-goals" class="text-lg font-semibold text-highlighted">{{ t('path.goals') }}</h2>
          <p class="mb-3 text-toned text-pretty">{{ t('path.goalsText') }}</p>
          <div class="grid gap-4 grid-cols-2 lg:grid-cols-4">
            <UFormField :label="t('path.weekly')"><USelect :model-value="form.content.weeklyWorkouts ?? 0" :items="[0, 1, 2, 3, 4, 5, 6, 7].map(n => ({ value: n, label: n ? String(n) : t('path.asProgram') }))" class="num w-full" @update:model-value="v => { form!.content.weeklyWorkouts = Number(v) || null }" /></UFormField>
            <UFormField v-for="h in HABITS" :key="h" :label="t(`habits.${h}`)"><UInput :model-value="habit(h)" type="number" :min="{ steps: 500, sleep: 3, water: 0.25 }[h]" :max="{ steps: 60000, sleep: 14, water: 8 }[h]" :step="{ steps: 1, sleep: 0.25, water: 0.25 }[h]" inputmode="decimal" class="num w-full" @change="setHabit(h, ($event.target as HTMLInputElement).value)"><template #trailing><span class="text-sm text-muted">{{ t(`habits.unit.${h}`) }}</span></template></UInput></UFormField>
          </div>
        </section>

        <section class="mt-10" aria-labelledby="p-phases">
          <h2 id="p-phases" class="text-lg font-semibold text-highlighted">{{ t('phases.title') }}</h2>
          <p class="mb-2 text-toned text-pretty">{{ t('path.phasesText') }}</p>
          <ol>
            <li v-for="(p, i) in form.content.phases" :key="p.id" :class="row">
              <USelect v-model="p.kind" :items="PHASE_KINDS.map(k => ({ value: k, label: t(`phase.${k}`) }))" :aria-label="t('phases.kind', { n: i + 1 })" class="w-44 max-sm:flex-1" />
              <USelect v-model="p.weeks" :items="Array.from({ length: 16 }, (_, n) => ({ value: n + 1, label: t('phases.weeks', { n: n + 1 }, n + 1) }))" :aria-label="t('phases.length', { n: i + 1 })" class="num w-40 max-sm:flex-1" />
              <UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" :aria-label="t('phases.remove', { n: i + 1 })" @click="drop('phases', p.id)" />
            </li>
          </ol>
          <UButton v-if="form.content.phases.length < 16 && phaseWeeks < form.weeks" variant="soft" icon="i-lucide-plus" class="mt-2" @click="addPhase">{{ t('phases.add') }}</UButton>
        </section>
        <AssignPathDialog v-if="assigning" v-model:open="assigning" :path="{ id, name: form.name, weeks: form.weeks }" />
      </template>
    </PageState>
  </div>
</template>
