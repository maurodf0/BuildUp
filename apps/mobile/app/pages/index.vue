<script setup lang="ts">
import { addDays, pathWeek, phaseOn, rhythm, weekStart } from '@buildup/shared'
import type { Day, Exercise } from '@buildup/shared'

const store = useWorkoutStore()
const alert = useRestAlert()
const format = useFormat()
const circuitText = useCircuit()
const askAlert = ref(false)

const account = useAccountStore()
const sync = useSyncStore()
const saveState = useSaveState()
const today = computed(() => store.today!)
const week = computed(() => today.value.content.days.filter(d => d.week === day.value.week))
const weeks = computed(() => Math.max(...today.value.content.days.map(d => d.week)))
const active = computed(() => store.today?.active)
const day = computed<Day>(() => today.value.day)
const doneCount = computed(() => Object.values(active.value?.done ?? {}).reduce((a, b) => a + b, 0))
const total = computed(() => day.value.blocks.flatMap(b => b.slots).reduce((n, s) => n + s.sets, 0))
const count = computed(() => day.value.blocks.flatMap(b => b.slots).length)
const places = computed(() => new Map(day.value.blocks.flatMap(b => b.slots).map((s, i) => [s.id, i + 1])))
const exercise = (id: string) => today.value.content.exercises.find(e => e.id === id)!

useTone(() => store.today?.day.id)

/** Ciò che si stava per iniziare, mentre si chiede il permesso per gli avvisi. */
let pending: Exercise[] | undefined
const picking = ref(false)
async function begin() {
  if (active.value) {
    if (store.session?.id !== active.value.id) await store.resume(active.value.id)
    return navigateTo('/allenamento')
  }
  if (await alert.refresh() === 'unknown' && !askAlert.value) {
    askAlert.value = true
    return
  }
  askAlert.value = false
  const exercises = pending
  if (await (exercises ? store.startFree(exercises) : store.start())) {
    picking.value = false
    await navigateTo('/allenamento')
  }
}
const beginPlanned = () => { pending = undefined; return begin() }
const beginFree = (exercises: Exercise[]) => { if (!picking.value) return; pending = exercises; return begin() }

async function enableAndBegin() {
  await alert.request().catch(() => undefined)
  await begin()
}

const intake = useIntakeStore()
const target = computed(() => intake.now)
const { $database } = useNuxtApp()
const times = shallowRef<number[]>([])
watch(() => [store.today, sync.syncedAt], async () => { times.value = await (await $database()).completedAt(weekStart(Date.now())) }, { immediate: true })
const days = computed(() => rhythm(times.value, 1)[0]!)
const trained = computed(() => times.value.length)
/** Finché non ci si allena, la settimana interessante è quella appena finita. */
const lastWeek = computed(() => !trained.value && !!today.value.last && today.value.last.startedAt >= addDays(weekStart(Date.now()), -7))

const habits = useHabitsStore()
const tracked = computed(() => account.mode === 'account' ? habits.items.filter(i => i.goal || i.value !== null) : [])
onMounted(async () => { await store.loadToday(); await intake.load(); await habits.load() })
const phase = computed(() => phaseOn(account.extras?.phases, isoDay()))
/** Il percorso in corso, se il coach ne ha assegnato uno. */
const path = computed(() => {
  const found = account.extras?.path
  const week = found ? pathWeek(found.startsOn, isoDay()) : 0
  return found && week >= 1 && week <= found.weeks ? { ...found, week } : undefined
})
const { brand } = useBrand()
const { t } = useI18n()
const now = useNow(30_000)
/** Il prossimo incontro di gruppo, se cade entro una settimana. */
const meeting = computed(() => account.extras?.events?.find(e => e.startsAt + e.minutes * 60_000 > now.value && e.startsAt < addDays(now.value, 7)))
</script>

<template>
  <div class="flex-1 flex flex-col">
    <div v-if="!store.today" class="flex-1 flex flex-col">
      <PageField :title="$t(account.solo ? 'solo.emptyTitle' : 'today.emptyTitle')"><p class="text-lg text-pretty">{{ account.solo ? $t('solo.emptyText') : $t('today.emptyText', { coach: account.extras?.coach ?? '' }) }}</p></PageField>
      <main class="w-full mx-auto max-w-xl px-5 space-y-3">
        <UButton v-if="meeting" size="xl" block variant="outline" color="neutral" to="/incontri" icon="i-lucide-users-round" :label="t('events.title')" />
        <UButton v-if="account.solo" size="xl" block to="/schede" :label="$t('solo.createPlan')" />
        <UButton v-else size="xl" block variant="soft" :loading="sync.running" :label="$t('today.check')" @click="sync.run(true)" />
        <UButton v-if="store.mayAdd" size="xl" block variant="ghost" color="neutral" icon="i-lucide-shuffle" :label="$t('free.start')" @click="picking = true" />
      </main>
    </div>
    <div v-else class="flex-1 flex flex-col">
      <PageField :title="day.name" :brand="brand">
        <p class="num">
          <template v-if="active">{{ $t('today.progress', { done: doneCount, total }) }}</template>
          <template v-else>{{ $t('today.summary', { exercises: count, sets: total, minutes: day.estimatedMinutes }) }}</template>
        </p>
        <MeterBar v-if="active" class="mt-2 mb-3" :value="doneCount" :total="total" />
        <p class="mt-1 flex items-center gap-1.5 text-sm"><UIcon :name="saveState.state === 'error' ? 'i-lucide-triangle-alert' : saveState.state === 'saving' ? 'i-lucide-loader-circle' : 'i-lucide-check'" class="size-4" />{{ account.mode === 'demo' ? $t('today.demo') : saveState.label }}</p>
        <p v-if="path" class="num mt-4 font-semibold text-pretty">{{ $t('today.path', { name: path.name, n: path.week, total: path.weeks }) }}</p>
        <p v-if="weeks > 1" class="num font-semibold" :class="{ 'mt-4': !path }">{{ $t('today.week', { n: day.week, total: weeks }) }}</p>
        <p v-if="phase" class="num font-semibold" :class="{ 'mt-4': weeks < 2 && !path }">{{ $t('phase.now', { name: $t(`phase.${phase.phase.kind}`), n: phase.week, total: phase.phase.weeks }) }}</p>
        <p v-if="phase?.phase.note" class="text-pretty">{{ phase.phase.note }}</p>
        <ol class="flex flex-wrap gap-x-5 gap-y-1" :class="weeks > 1 ? 'mt-1' : 'mt-5'" :aria-label="$t('today.sequence')">
          <li v-for="d in week" :key="d.id" :aria-current="d.id === day.id ? 'step' : undefined" class="flex items-center gap-2" :class="d.id === day.id ? 'font-bold' : 'opacity-90'"><span v-if="d.id === day.id" class="size-2 rounded-full bg-white" aria-hidden="true" />{{ d.name }}</li>
        </ol>
      </PageField>
      <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8">
        <NuxtLink v-if="account.mode === 'account' && !account.solo && account.extras && !account.extras.person" to="/partenza" class="mb-7 flex items-center gap-4 min-h-18 px-4 py-2 rounded-3xl bg-(--selected) text-(--selected-text) active:brightness-95"><UIcon name="i-lucide-clipboard-list" class="size-6 shrink-0" /><span class="flex-1"><span class="block text-lg font-semibold">{{ $t('person.prompt') }}</span><span class="block text-sm">{{ $t('person.promptText') }}</span></span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0" /></NuxtLink>
        <NuxtLink v-if="account.extras?.review && !account.extras.review.sent" to="/recensione" class="mb-7 flex items-center gap-4 min-h-18 px-4 py-2 rounded-3xl bg-(--selected) text-(--selected-text) active:brightness-95"><UIcon name="i-lucide-quote" class="size-6 shrink-0" /><span class="flex-1"><span class="block text-lg font-semibold">{{ $t('review.ask', { coach: account.extras.coach }) }}</span><span class="block text-sm">{{ $t('review.askText') }}</span></span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0" /></NuxtLink>
        <NuxtLink v-if="meeting" to="/incontri" class="mb-7 flex items-center gap-4 min-h-18 px-4 py-2 rounded-3xl bg-(--selected) text-(--selected-text) active:brightness-95"><UIcon name="i-lucide-users-round" class="size-6 shrink-0" /><span class="flex-1 min-w-0"><span class="num block text-lg font-semibold leading-snug first-letter:uppercase">{{ format.when(meeting.startsAt) }}</span><span class="block">{{ meeting.title || meeting.group }}, {{ t(`events.short.${meeting.answer ?? 'none'}`) }}</span></span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0" /></NuxtLink>
        <section class="mb-7" aria-labelledby="week">
          <div class="mb-2.5 flex items-baseline justify-between gap-3"><h2 id="week" class="font-semibold text-highlighted">{{ $t('today.thisWeek') }}</h2><p class="text-muted">{{ $t('today.workouts', { n: trained }, trained) }}</p></div>
          <ol class="grid grid-cols-7 gap-1.5" aria-hidden="true">
            <li v-for="d in days" :key="d.at" class="h-13 rounded-2xl grid place-items-center text-sm font-semibold uppercase" :class="d.count ? 'tone-button text-white' : d.state === 'today' ? 'ring-2 ring-inset ring-primary text-highlighted' : d.state === 'past' ? 'bg-muted text-toned' : 'bg-muted/50 text-muted'"><UIcon v-if="d.count" name="i-lucide-check" class="size-5" /><template v-else>{{ format.weekday(d.at) }}</template></li>
          </ol>
          <NuxtLink :to="lastWeek ? '/settimana?scorsa' : '/settimana'" class="mt-1 -mb-3 inline-flex items-center gap-1 min-h-12 font-medium text-(--selected-text)">{{ $t(lastWeek ? 'recapWeek.link' : 'recapWeek.title') }}<UIcon name="i-lucide-chevron-right" class="size-4" /></NuxtLink>
        </section>

        <h2 class="sr-only">{{ $t('today.exercises') }}</h2>
        <ol class="space-y-5">
          <li v-for="block in day.blocks" :key="block.id" :class="{ '-mx-3 p-3 rounded-3xl bg-muted': block.slots.length > 1 || block.timer }">
            <p v-if="block.timer" class="num mb-3 flex items-start gap-1.5 text-sm font-medium text-(--selected-text)"><UIcon name="i-lucide-timer" class="mt-0.5 size-4 shrink-0" />{{ circuitText(block) }}</p>
            <p v-else-if="block.slots.length > 1" class="mb-3 flex items-center gap-1.5 text-sm font-medium text-toned">
              <UIcon name="i-lucide-repeat" class="size-4" />{{ $t('superset') }}
            </p>
            <div v-for="slot in block.slots" :key="slot.id" class="flex items-center gap-4 not-first:mt-4">
              <SetMark :place="places.get(slot.id)!" :sets="slot.sets" :done="active?.done[slot.id] ?? 0" />
              <span class="flex-1 min-w-0">
                <span class="block text-lg leading-snug font-semibold text-highlighted">{{ exercise(slot.exerciseId).name }}</span>
                <span v-if="today.bests[slot.exerciseId]" class="num block text-muted">{{ $t('today.best', { values: format.setValues(today.bests[slot.exerciseId]!, exercise(slot.exerciseId)) }) }}</span>
              </span>
              <span class="num shrink-0 text-right text-lg font-semibold text-highlighted">{{ block.timer ? format.amount(slot, exercise(slot.exerciseId)) : slot.test ? $t('test.short') : format.target(slot, exercise(slot.exerciseId)) }}</span>
            </div>
          </li>
        </ol>
        <NuxtLink v-if="target" to="/calorie" replace class="mt-7 flex items-center gap-4 min-h-18 px-4 rounded-3xl bg-muted active:brightness-95">
          <MacroRing :grams="target" class="size-12 shrink-0"><UIcon name="i-lucide-flame" class="size-5 text-toned" /></MacroRing>
          <span class="flex-1"><span class="block text-sm text-toned">{{ target.name ? $t('calories.todayNamed', { name: target.name }) : $t('calories.today') }}</span><span class="num block text-lg font-semibold text-highlighted">{{ $t('calories.kcal', { n: format.number(target.kcal) }) }}</span></span>
          <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
        </NuxtLink>

        <NuxtLink v-if="account.mode === 'account'" to="/abitudini" class="mt-3 flex items-center gap-4 min-h-18 px-4 py-3 rounded-3xl bg-muted active:brightness-95">
          <span class="flex-1 min-w-0">
            <span class="block text-lg font-semibold text-highlighted">{{ $t('habits.title') }}</span>
            <span v-if="tracked.length" class="num mt-1 grid gap-x-5" :style="{ gridTemplateColumns: `repeat(${tracked.length}, minmax(0, 1fr))` }">
              <span v-for="i in tracked" :key="i.habit"><span class="block text-sm text-toned">{{ $t(`habits.${i.habit}`) }}</span><span class="block font-semibold text-highlighted">{{ i.value === null ? '–' : format.habit(i.habit, i.value) }}</span><span class="mt-1 block h-1.5 rounded-full bg-accented overflow-hidden" aria-hidden="true"><span class="block h-full rounded-full tone-button origin-left" :style="{ transform: `scaleX(${i.goal ? Math.min(1, (i.value ?? 0) / i.goal) : i.value ? 1 : 0})` }" /></span></span>
            </span>
            <span v-else class="block text-sm text-toned">{{ $t('habits.start') }}</span>
          </span>
          <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
        </NuxtLink>

        <button v-if="!active && store.mayAdd" type="button" class="mt-3 w-full flex items-center gap-4 min-h-18 px-4 py-2 rounded-3xl bg-muted text-left active:brightness-95" @click="picking = true"><UIcon name="i-lucide-shuffle" class="size-6 shrink-0 text-(--selected-text)" /><span class="flex-1"><span class="block text-lg font-semibold text-highlighted">{{ $t('free.start') }}</span><span class="block text-sm text-toned">{{ $t('free.startText') }}</span></span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" /></button>

        <NuxtLink
          v-if="today.last && !active" :to="`/riepilogo/${today.last.id}`"
          class="flex min-h-14 items-center justify-between gap-4 border-y border-default py-2 text-toned active:bg-muted transition-colors duration-100"
        >
          <span>{{ $t('today.last', { name: today.last.snapshot.day.name, when: format.daysAgo(today.last.startedAt) }) }}</span>
          <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0" />
        </NuxtLink>
      </main>

      <div class="sticky bottom-[calc(4rem+var(--inset-bottom)+1px)] bg-linear-to-t from-(--ui-bg) from-70% to-transparent">
        <div class="mx-auto max-w-xl px-5 pt-6 pb-3">
          <p v-if="store.saving === 'error'" role="alert" class="mb-2 text-sm text-error">{{ $t('save.retryHint') }}</p>
          <UButton size="xl" block :loading="store.saving === 'saving'" :label="active ? $t('today.resume') : $t('today.start')" @click="beginPlanned" />
        </div>
      </div>
    </div>
    <USlideover v-model:open="askAlert" side="bottom" :title="$t('alert.askTitle')" :description="$t('alert.askBody')">
      <template #footer>
        <div class="w-full space-y-2">
          <UButton size="xl" block :label="$t('alert.enable')" @click="enableAndBegin" />
          <UButton size="xl" block variant="ghost" color="neutral" :label="$t('alert.later')" @click="begin" />
        </div>
      </template>
    </USlideover>
    <ExerciseSheet v-model:open="picking" :busy="store.saving === 'saving'" :confirm="n => $t('free.begin', { n }, n)" @pick="beginFree" />
  </div>
</template>
