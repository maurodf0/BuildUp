<script setup lang="ts">
import { checkTrends, trainingBetween } from '@buildup/shared'
import type { CheckQuestion } from '@buildup/shared'

const props = defineProps<{ data: ClientDetail }>()
const emit = defineEmits<{ request: [], changed: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { relative, date, shortDate, decimal, number, signed } = useWhen()
const DAY = 86_400_000
const trends = computed(() => checkTrends(props.data.checks))
const lines = computed(() => trends.value.filter(x => x.kind !== 'yesno' && x.points.length > 1))
const answers = computed(() => trends.value.filter(x => x.kind === 'yesno' && x.points.length > 1))
const sent = computed(() => props.data.checks.filter(c => c.submittedAt).sort((a, b) => b.submittedAt!.localeCompare(a.submittedAt!)))
const waiting = computed(() => props.data.checks.filter(c => !c.submittedAt))
const average = (points: { value: number }[]) => decimal((points.reduce((n, p) => n + p.value, 0) / points.length).toFixed(1))

/** Il check letto insieme a ciò che è successo prima: allenamenti, volume e peso dal check precedente. */
const enriched = computed(() => sent.value.map((c, i) => {
  const to = Date.parse(c.submittedAt!)
  const older = sent.value[i + 1]
  const from = older ? Date.parse(older.submittedAt!) : to - 7 * DAY
  return { ...c, first: !older, period: trainingBetween(props.data.sessions, from, to), from }
}))
function change(c: ClientCheck, q: CheckQuestion) {
  const points = trends.value.find(x => x.id === `${q.id} ${q.kind}`)?.points ?? []
  const i = points.findIndex(p => p.at === Date.parse(c.submittedAt!))
  if (i < 1 || q.kind === 'yesno') return ''
  const by = Math.round((points[i]!.value - points[i - 1]!.value) * 100) / 100
  return by ? signed(by) : '='
}
function answer(c: ClientCheck, q: CheckQuestion) {
  const a = c.answers?.[q.id]
  if (!a || a.value === '') return '–'
  if (a.kind === 'scale') return t('checks.outOfTen', { n: a.value })
  if (a.kind === 'yesno') return t(a.value ? 'state.yes' : 'state.no')
  if (a.kind === 'weight') return `${decimal(a.value)} kg`
  if (a.kind === 'number') return `${decimal(a.value)} ${q.unit ?? ''}`
  if (a.kind === 'photos') return t('checks.photosSent', { n: a.value.length }, a.value.length)
  return a.value
}
const replies = reactive<Record<string, string>>({})
const reply = (id: string) => attempt(async () => {
  await $fetch(`/api/v1/checks/${id}/reply` as string, { method: 'POST', body: { reply: replies[id] } })
  emit('changed')
})
const withdraw = (id: string) => attempt(async () => {
  await $fetch(`/api/v1/checks/${id}` as string, { method: 'DELETE' })
  emit('changed')
})
</script>

<template>
  <div>
    <UButton v-if="!data.archivedAt" icon="i-lucide-plus" class="mb-8" @click="$emit('request')">{{ t('client.requestCheck') }}</UButton>
    <EmptyState v-if="!data.checks.length" :title="t('client.noChecks')" :text="t('client.noChecksText')" />

    <section v-if="lines.length || answers.length" class="mb-12" aria-labelledby="trend">
      <h2 id="trend" class="mb-5 text-lg font-semibold text-highlighted">{{ t('checks.trend') }}</h2>
      <div class="grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-9 lg:grid-cols-2">
        <div v-for="x in lines" :key="x.id">
          <LineChart :points="x.points" :label="x.label" :unit="x.unit" :domain="x.kind === 'scale' ? [0, 10] : undefined" :date="date" :decimal="decimal" />
          <p class="num mt-1 text-sm text-muted">{{ t('checks.average', { n: average(x.points), count: x.points.length }) }}</p>
        </div>
      </div>
      <ul v-if="answers.length" class="mt-8 max-w-3xl">
        <li v-for="x in answers" :key="x.id" class="flex flex-wrap items-center gap-x-6 gap-y-2 py-2">
          <span class="flex-1 min-w-56 font-medium text-highlighted">{{ x.label }}</span>
          <span class="flex gap-1.5" aria-hidden="true"><span v-for="p in x.points.slice(-12)" :key="p.at" :title="`${date(p.at)}: ${t(p.value ? 'state.yes' : 'state.no')}`" class="size-3.5 rounded-full" :class="p.value ? 'bg-(--ui-primary)' : 'ring-2 ring-inset ring-(--ui-border-accented)'" /></span>
          <span class="num text-sm text-muted">{{ t('checks.yesCount', { yes: x.points.filter(p => p.value).length, n: x.points.length }) }}</span>
        </li>
      </ul>
    </section>

    <section v-if="waiting.length" class="mb-10 max-w-3xl">
      <h2 class="mb-1 text-lg font-semibold text-highlighted">{{ t('checks.waiting') }}</h2>
      <p v-for="c in waiting" :key="c.id" class="flex flex-wrap items-center gap-x-4 min-h-12"><span class="font-medium text-highlighted">{{ c.name }}</span><span class="flex-1 text-sm text-muted">{{ t('client.due', { when: relative(c.dueOn) }) }}</span><UButton variant="ghost" color="neutral" @click="withdraw(c.id)">{{ t('client.withdraw') }}</UButton></p>
    </section>

    <section v-if="enriched.length" class="max-w-4xl">
      <h2 class="text-lg font-semibold text-highlighted">{{ t('checks.received') }}</h2>
      <article v-for="c in enriched" :key="c.id" class="border-b border-default py-7">
        <div class="flex flex-wrap items-baseline justify-between gap-x-4">
          <h3 class="text-lg font-semibold text-highlighted">{{ c.name }}</h3>
          <p class="text-sm text-muted">{{ t('client.submitted', { when: relative(c.submittedAt!) }) }}</p>
        </div>
        <p class="num mt-1 text-toned">{{ t('checks.period', { from: shortDate(c.from), workouts: t('checks.periodWorkouts', { n: c.period.workouts }, c.period.workouts), sets: c.period.sets, volume: number(c.period.volume), minutes: c.period.minutes }) }}</p>
        <dl class="mt-5 grid gap-x-12 gap-y-5 md:grid-cols-2">
          <div v-for="q in c.questions" :key="q.id" :class="{ 'md:col-span-2': q.kind === 'text' }">
            <dt class="text-muted">{{ q.label }}</dt>
            <dd class="num flex items-baseline justify-between gap-4"><span class="text-lg font-semibold text-highlighted whitespace-pre-wrap">{{ answer(c, q) }}</span><span v-if="change(c, q)" class="text-sm text-toned"><span class="sr-only">{{ t('checks.versus') }} </span>{{ change(c, q) }}</span></dd>
            <dd v-if="q.kind === 'scale' && c.answers?.[q.id]"><ScaleBar class="mt-1.5" :value="Number(c.answers[q.id]!.value)" /></dd>
          </div>
        </dl>
        <div v-if="c.reply" class="mt-6 rounded-2xl bg-(--selected) text-(--selected-text) p-4"><p class="text-sm">{{ t('client.yourReply') }}</p><p class="whitespace-pre-wrap font-medium">{{ c.reply }}</p></div>
        <form v-else class="mt-6 space-y-2" @submit.prevent="reply(c.id)">
          <UTextarea v-model="replies[c.id]" :aria-label="t('client.reply')" :placeholder="t('client.reply')" autoresize :rows="2" class="w-full" maxlength="4000" required />
          <UButton type="submit" icon="i-lucide-send">{{ t('client.sendReply') }}</UButton>
        </form>
      </article>
    </section>
  </div>
</template>
