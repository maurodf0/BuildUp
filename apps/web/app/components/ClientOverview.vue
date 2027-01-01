<script setup lang="ts">
import { bestSet, checkTrends, daySlots, lastChange, loadJump, loadWeeks, packageState, plannedSets, splitOddWeights, trainingBetween, weekly, workoutMinutes } from '@buildup/shared'

const props = defineProps<{ data: ClientDetail, lifts: ClientLift[] }>()
defineEmits<{ program: [] }>()
const { t } = useI18n()
const { relative, date, set, shortDate, decimal, number, signed } = useWhen()
const DAY = 86_400_000
const now = Date.now()
const month = computed(() => trainingBetween(props.data.sessions, now - 28 * DAY, now))
const before = computed(() => trainingBetween(props.data.sessions, now - 56 * DAY, now - 28 * DAY))
const weight = computed(() => measurePoints(props.data.measurements, 'weight'))
const weightChange = computed(() => {
  const list = splitOddWeights(weight.value).points
  const last = list.at(-1)
  const old = list.findLast(p => last && p.at <= last.at - 25 * DAY) ?? list[0]
  return last && old && old !== last ? { change: Math.round((last.value - old.value) * 100) / 100, at: old.at } : undefined
})
const target = computed(() => props.data.nutrition.find(n => n.until === null))
const bars = computed(() => weekly(props.data.sessions.filter(s => s.status === 'completed').map(s => ({ at: s.startedAt, value: 1 })), 12))
const current = computed(() => props.data.programs[0])
const last = computed(() => props.data.sessions[0])
const planned = computed(() => last.value ? Math.max(last.value.sets.length, daySlots(last.value.snapshot.day).reduce((n, x) => n + plannedSets(x), 0)) : 0)
/** La serie migliore di ogni esercizio, nell'ordine in cui è stato fatto. */
const lifted = computed(() => [...Map.groupBy([...last.value?.sets ?? []].sort((a, b) => a.performedAt - b.performedAt), x => x.exerciseId)].map(([id, sets]) => ({ id, name: last.value!.snapshot.exercises.find(e => e.id === id)?.name ?? '', best: bestSet(sets)! })))

/** Ciò che merita uno sguardo, ricavato dai dati. Sono segnali, non giudizi: decide il coach. */
const signals = computed(() => {
  const found: { id: string, icon: string, text: string, to: Record<string, string> }[] = []
  const unread = props.data.checks.filter(c => c.submittedAt && !c.repliedAt)
  const pains = props.data.pains.filter(p => !p.handled)
  if (pains.length) found.push({ id: 'pains', icon: 'i-lucide-bandage', text: t('overview.pains', { n: pains.length, area: t(`area.${pains[0]!.area}`).toLowerCase() }, pains.length), to: { vista: 'partenza' } })
  const certificate = props.data.person?.certificateOn
  if (certificate && certificate < isoDay()) found.push({ id: 'certificate', icon: 'i-lucide-file-warning', text: t('overview.certificate'), to: { vista: 'partenza' } })
  if (unread.length) found.push({ id: 'unread', icon: 'i-lucide-clipboard-check', text: t('overview.unread', { n: unread.length }, unread.length), to: { vista: 'check' } })
  for (const trend of checkTrends(props.data.checks)) {
    const change = lastChange(trend.points)
    if (trend.kind === 'scale' && change !== undefined && Math.abs(change) >= 3) found.push({ id: trend.id, icon: change < 0 ? 'i-lucide-trending-down' : 'i-lucide-trending-up', text: t('overview.jump', { label: trend.label, from: trend.points.at(-2)!.value, to: trend.points.at(-1)!.value }), to: { vista: 'check' } })
  }
  const jump = loadJump(loadWeeks(props.data.sessions, 6, now))
  if (jump) found.push({ id: 'jump', icon: 'i-lucide-chart-no-axes-column-increasing', text: t(`load.jump.${jump.kind}`, { value: number(jump.value), usual: number(jump.usual), when: shortDate(jump.at) }), to: { vista: 'progressi' } })
  for (const g of props.data.goals) if (g.state === 'behind' || g.state === 'over') found.push({ id: g.id, icon: 'i-lucide-target', text: t(`overview.goal.${g.state}`, { name: g.kind === 'weight' ? t('goal.weight') : g.name, target: number(g.target) }), to: { vista: 'progressi' } })
  const pack = props.data.packages[0]
  const ends = pack && packageState(pack, isoDay()).state
  if (pack && ends !== 'open') found.unshift({ id: 'pack', icon: 'i-lucide-clock-alert', text: `${pack.title}: ${t(`packages.state.${ends}`).toLowerCase()}`, to: { vista: 'note' } })
  return found.slice(0, 5)
})
/** Quattro periodi di quattro settimane: basta per capire la direzione. */
const volumes = computed(() => [3, 2, 1, 0].map(i => trainingBetween(props.data.sessions, now - (i + 1) * 28 * DAY, now - i * 28 * DAY)))
const trend = (list: number[]) => list.filter(Boolean).length > 1 ? list.slice(list.findIndex(Boolean)) : []
const stat = 'num text-3xl font-bold tracking-tight text-highlighted'
</script>

<template>
  <div class="space-y-12">
    <dl class="grid grid-cols-2 gap-x-8 gap-y-7 lg:grid-cols-4">
      <div>
        <dt class="text-toned">{{ t('overview.workouts') }}</dt>
        <dd class="flex items-center justify-between gap-3 max-w-60"><span :class="stat">{{ month.workouts }}</span><SparkLine v-if="trend(volumes.map(v => v.workouts)).length" :values="trend(volumes.map(v => v.workouts))" class="max-sm:hidden" /></dd>
        <dd class="num text-sm text-muted">{{ t('overview.before', { n: before.workouts }) }}</dd>
      </div>
      <div>
        <dt class="text-toned">{{ t('overview.volume') }}</dt>
        <dd class="flex items-center justify-between gap-3 max-w-60"><span :class="stat">{{ number(month.volume) }} <span class="text-lg font-semibold">kg</span></span><SparkLine v-if="trend(volumes.map(v => v.volume)).length" :values="trend(volumes.map(v => v.volume))" class="max-xl:hidden" /></dd>
        <dd class="num text-sm text-muted">{{ t('overview.before', { n: `${number(before.volume)} kg` }) }}</dd>
      </div>
      <div>
        <dt class="text-toned">{{ t('measure.weight') }}</dt>
        <template v-if="weight.length">
          <dd class="flex items-center justify-between gap-3 max-w-60"><span :class="stat">{{ decimal(String(weight.at(-1)!.value)) }} <span class="text-lg font-semibold">kg</span></span><SparkLine v-if="weight.length > 1" :values="splitOddWeights(weight).points.slice(-8).map(p => p.value)" class="max-sm:hidden" /></dd>
          <dd class="num text-sm text-muted">{{ weightChange ? t('overview.change', { change: `${signed(weightChange.change)} kg`, date: shortDate(weightChange.at) }) : date(weight.at(-1)!.at) }}</dd>
        </template>
        <dd v-else class="text-muted">{{ t('overview.noWeight') }}</dd>
      </div>
      <div>
        <dt class="text-toned">{{ t('overview.calories') }}</dt>
        <template v-if="target">
          <dd class="flex items-center justify-between gap-3 max-w-60"><span :class="stat">{{ number(target.kcal) }} <span class="text-lg font-semibold">kcal</span></span><MacroRing :grams="target" class="size-9 max-xl:hidden" /></dd>
          <dd class="num text-sm text-muted">{{ t('nutrition.short', { protein: target.protein, carbs: target.carbs, fat: target.fat }) }}</dd>
        </template>
        <dd v-else><NuxtLink :to="{ query: { vista: 'calorie' } }" class="font-semibold text-(--selected-text) hover:underline underline-offset-4">{{ t('overview.setCalories') }}</NuxtLink></dd>
      </div>
    </dl>

    <div class="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div class="space-y-10">
        <section v-if="signals.length" aria-labelledby="signals">
          <h2 id="signals" class="text-lg font-semibold text-highlighted mb-1">{{ t('overview.signals') }}</h2>
          <NuxtLink v-for="s in signals" :key="s.id" :to="{ query: s.to }" class="group flex items-center gap-3 min-h-12 -mx-3 px-3 rounded-xl hover:bg-muted transition-colors duration-100">
            <UIcon :name="s.icon" class="size-5 shrink-0 text-(--selected-text)" /><span class="flex-1 text-highlighted">{{ s.text }}</span><UIcon name="i-lucide-chevron-right" class="size-4 text-muted" />
          </NuxtLink>
        </section>
        <WeekBars :bars="bars" :label="t('overview.weekly')" :date="shortDate"><span>{{ t('overview.thisWeek') }}</span></WeekBars>
      </div>
      <NuxtLink v-if="last" :to="{ query: { vista: 'storico', sessione: last.id } }" class="flex flex-col justify-between gap-10 rounded-3xl tone-button text-white p-6 hover:brightness-110 transition-[filter] duration-100">
        <span>
          <span class="block font-medium">{{ t('client.lastWorkout') }}</span>
          <span class="mt-1 block text-2xl font-bold tracking-tight">{{ last.snapshot.day.name }}</span>
          <span class="num block">{{ relative(last.startedAt) }}<template v-if="last.endedAt">, {{ t('client.minutes', { n: workoutMinutes(last) }) }}</template></span>
        </span>
        <span class="block">
          <span v-for="x in lifted.slice(0, 4)" :key="x.id" class="flex justify-between gap-4 py-1"><span class="truncate">{{ x.name }}</span><span class="num shrink-0 font-semibold">{{ set(x.best) }}</span></span>
          <span v-if="lifted.length > 4" class="num block py-1">{{ t('overview.others', { n: lifted.length - 4 }, lifted.length - 4) }}</span>
          <MeterBar class="mt-3" :value="last.sets.length" :total="planned" />
          <span class="num mt-2 block font-medium">{{ t('today.sets', { done: last.sets.length, total: planned }) }} {{ t('overview.sets') }}</span>
        </span>
      </NuxtLink>
      <p v-else class="text-muted">{{ t(data.joined ? 'today.neverTrained' : 'client.notJoined') }}</p>
    </div>

    <section class="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-y border-default py-4">
      <template v-if="current">
        <div><h2 class="text-toned">{{ t('client.program') }}</h2><NuxtLink :to="`/schede/${current.id}`" class="text-lg font-semibold text-highlighted hover:underline underline-offset-4">{{ current.name }}</NuxtLink></div>
        <p class="text-toned">{{ t(current.publishedRev === null ? 'program.draft' : current.publishedRev === current.draftRev ? 'program.published' : 'program.changed') }}<template v-if="current.endsOn">, {{ t('today.ends', { when: relative(current.endsOn) }) }}</template></p>
        <UButton variant="soft" icon="i-lucide-pencil" :to="`/schede/${current.id}`">{{ t('overview.editProgram') }}</UButton>
      </template>
      <EmptyState v-else class="!py-2" :title="t('client.noProgram')" :text="t('client.noProgramText')"><UButton icon="i-lucide-plus" @click="$emit('program')">{{ t('client.newProgram') }}</UButton></EmptyState>
    </section>

    <div class="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-2">
      <LineChart v-if="weight.length > 1" :date="date" :decimal="decimal" :points="weight" :label="t('measure.weight')" :odd="values => t('measure.odd', { values })" unit="kg" />
      <LineChart v-if="lifts[0] && lifts[0].points.length > 1" :date="date" :decimal="decimal" :points="lifts[0].points" :label="lifts[0].name" unit="kg" />
    </div>
  </div>
</template>
