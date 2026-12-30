<script setup lang="ts">
import { checkTrends, lastChange, packageState, splitOddWeights, trainingBetween, weekly, workoutMinutes } from '@buildup/shared'

const props = defineProps<{ data: ClientDetail, lifts: ClientLift[] }>()
defineEmits<{ program: [] }>()
const { t } = useI18n()
const { relative, date, shortDate, decimal, number, signed } = useWhen()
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
const done = computed(() => last.value ? Object.fromEntries(last.value.snapshot.day.blocks.flatMap(b => b.slots).map(x => [x.id, last.value!.sets.filter(s => s.slotId === x.id).length])) : {})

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
  for (const l of props.lifts) {
    const recent = l.points.slice(-4)
    if (recent.length === 4 && now - recent[3]!.at < 21 * DAY && Math.max(...recent.map(p => p.value)) === recent[0]!.value) found.push({ id: l.id, icon: 'i-lucide-move-right', text: t('overview.stalled', { name: l.name, weight: decimal(String(recent[0]!.value)) }), to: { vista: 'progressi', esercizio: l.id } })
  }
  const pack = props.data.packages[0]
  const ends = pack && packageState(pack, isoDay()).state
  if (pack && ends !== 'open') found.unshift({ id: 'pack', icon: 'i-lucide-clock-alert', text: `${pack.title}: ${t(`packages.state.${ends}`).toLowerCase()}`, to: { vista: 'note' } })
  return found.slice(0, 5)
})
const stat = 'num text-3xl font-bold tracking-tight text-highlighted'
</script>

<template>
  <div class="space-y-11">
    <dl class="grid grid-cols-2 gap-x-8 gap-y-7 lg:grid-cols-4">
      <div><dt class="text-toned">{{ t('overview.workouts') }}</dt><dd :class="stat">{{ month.workouts }}</dd><dd class="num text-sm text-muted">{{ t('overview.before', { n: before.workouts }) }}</dd></div>
      <div><dt class="text-toned">{{ t('overview.volume') }}</dt><dd :class="stat">{{ number(month.volume) }} <span class="text-lg font-semibold">kg</span></dd><dd class="num text-sm text-muted">{{ t('overview.before', { n: `${number(before.volume)} kg` }) }}</dd></div>
      <div>
        <dt class="text-toned">{{ t('measure.weight') }}</dt>
        <template v-if="weight.length"><dd :class="stat">{{ decimal(String(weight.at(-1)!.value)) }} <span class="text-lg font-semibold">kg</span></dd><dd class="num text-sm text-muted">{{ weightChange ? t('overview.change', { change: `${signed(weightChange.change)} kg`, date: shortDate(weightChange.at) }) : date(weight.at(-1)!.at) }}</dd></template>
        <dd v-else class="text-muted">{{ t('overview.noWeight') }}</dd>
      </div>
      <div>
        <dt class="text-toned">{{ t('overview.calories') }}</dt>
        <template v-if="target"><dd :class="stat">{{ number(target.kcal) }} <span class="text-lg font-semibold">kcal</span></dd><dd class="num text-sm text-muted">{{ t('nutrition.short', { protein: target.protein, carbs: target.carbs, fat: target.fat }) }}</dd></template>
        <dd v-else><NuxtLink :to="{ query: { vista: 'calorie' } }" class="font-semibold text-(--selected-text) hover:underline underline-offset-4">{{ t('overview.setCalories') }}</NuxtLink></dd>
      </div>
    </dl>

    <section v-if="signals.length" aria-labelledby="signals">
      <h2 id="signals" class="text-lg font-semibold text-highlighted mb-1">{{ t('overview.signals') }}</h2>
      <NuxtLink v-for="s in signals" :key="s.id" :to="{ query: s.to }" class="group flex items-center gap-3 min-h-12 -mx-3 px-3 rounded-xl hover:bg-muted transition-colors duration-100">
        <UIcon :name="s.icon" class="size-5 shrink-0 text-(--selected-text)" /><span class="flex-1 text-highlighted">{{ s.text }}</span><UIcon name="i-lucide-chevron-right" class="size-4 text-muted" />
      </NuxtLink>
    </section>

    <div class="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div class="space-y-10">
        <WeekBars :bars="bars" :label="t('overview.weekly')" :date="shortDate"><span>{{ t('overview.thisWeek') }}</span></WeekBars>
        <LineChart v-if="weight.length > 1" :date="date" :decimal="decimal" :points="weight" :label="t('measure.weight')" :odd="values => t('measure.odd', { values })" unit="kg" />
        <LineChart v-if="lifts[0] && lifts[0].points.length > 1" :date="date" :decimal="decimal" :points="lifts[0].points" :label="lifts[0].name" unit="kg" />
      </div>
      <div class="space-y-9">
        <section>
          <h2 class="text-lg font-semibold text-highlighted mb-2">{{ t('client.program') }}</h2>
          <template v-if="current">
            <NuxtLink :to="`/schede/${current.id}`" class="font-semibold text-(--selected-text) hover:underline underline-offset-4">{{ current.name }}</NuxtLink>
            <p class="text-muted">{{ t(current.publishedRev === null ? 'program.draft' : current.publishedRev === current.draftRev ? 'program.published' : 'program.changed') }}<template v-if="current.endsOn">, {{ t('today.ends', { when: relative(current.endsOn) }) }}</template></p>
          </template>
          <EmptyState v-else class="!py-2" :title="t('client.noProgram')" :text="t('client.noProgramText')"><UButton icon="i-lucide-plus" @click="$emit('program')">{{ t('client.newProgram') }}</UButton></EmptyState>
        </section>
        <section>
          <h2 class="text-lg font-semibold text-highlighted mb-2">{{ t('client.lastWorkout') }}</h2>
          <NuxtLink v-if="last" :to="{ query: { vista: 'storico', sessione: last.id } }" class="block rounded-3xl tone-button text-white p-5 hover:brightness-110 transition-[filter] duration-100">
            <p class="text-lg font-bold">{{ last.snapshot.day.name }}</p>
            <p class="mb-4">{{ relative(last.startedAt) }}<template v-if="last.endedAt">, {{ t('client.minutes', { n: workoutMinutes(last) }) }}</template></p>
            <WorkoutStack :day="last.snapshot.day" :done="done" />
          </NuxtLink>
          <p v-else class="text-muted">{{ t(data.joined ? 'today.neverTrained' : 'client.notJoined') }}</p>
        </section>
      </div>
    </div>
  </div>
</template>
