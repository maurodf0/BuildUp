<script setup lang="ts">
/** Come va l'attività: pochi conti, ognuno con ciò che lo spiega. */
interface Numbers {
  since: string
  clients: { id: string, name: string, createdAt: string, archivedAt: string | null, joined: boolean, renewsOn: string | null }[]
  workouts: { clientId: string, at: number }[]
  checks: { asked: number, answered: number, replied: number, replyHours: number | null }
  leads: { createdAt: string, state: string, source: string }[]
}
const props = defineProps<{ visits: Visit[] }>()
const { t } = useI18n()
const { language, number, shortDate } = useWhen()
const { data, error, status, refresh } = useFetch<Numbers>('/api/v1/numbers', { key: 'numbers' })
const DAY = 86_400_000
const at = (v: string) => new Date(v).getTime()
const active = computed(() => data.value?.clients.filter(c => !c.archivedAt) ?? [])
const recent = computed(() => new Set(data.value?.workouts.filter(w => w.at > Date.now() - 14 * DAY).map(w => w.clientId)))
const training = computed(() => active.value.filter(c => c.joined && recent.value.has(c.id)).length)
/** Chi c'era tre mesi fa e c'è ancora. Con meno di tre mesi di storia non si può dire. */
const kept = computed(() => {
  const then = Date.now() - 90 * DAY
  const before = data.value?.clients.filter(c => at(c.createdAt) < then && (!c.archivedAt || at(c.archivedAt) > then)) ?? []
  return before.length ? { still: before.filter(c => !c.archivedAt).length, of: before.length } : undefined
})
const facts = computed(() => {
  const c = data.value!.checks
  return [
    { id: 'clients', value: String(active.value.length), text: t('numbers.training', { n: training.value }, training.value) },
    { id: 'kept', value: kept.value ? `${Math.round(kept.value.still / kept.value.of * 100)}%` : '–', text: kept.value ? t('numbers.keptText', kept.value) : t('numbers.keptNone') },
    { id: 'checks', value: c.asked ? `${Math.round(c.answered / c.asked * 100)}%` : '–', text: c.asked ? t('numbers.checksText', { answered: c.answered, asked: c.asked }) : t('numbers.checksNone') },
    { id: 'reply', value: c.replyHours === null ? '–' : c.replyHours < 48 ? t('numbers.hours', { n: Math.max(1, Math.round(c.replyHours)) }) : t('numbers.days', { n: Math.round(c.replyHours / 24) }), text: t('numbers.replyText') },
  ]
})
function monday(v: number) {
  const d = new Date(v)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - (d.getDay() + 6) % 7)
  return d
}
const weeks = computed(() => Array.from({ length: 12 }, (_, i) => {
  const start = monday(Date.now())
  start.setDate(start.getDate() - (11 - i) * 7)
  const end = new Date(start)
  end.setDate(end.getDate() + 7)
  return { at: start.getTime(), value: data.value?.workouts.filter(w => w.at >= start.getTime() && w.at < end.getTime()).length ?? 0 }
}))
const months = computed(() => Array.from({ length: 6 }, (_, i) => {
  const start = new Date(new Date().getFullYear(), new Date().getMonth() - i, 1)
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 1)
  const inside = (v: string | null) => !!v && at(v) >= start.getTime() && at(v) < end.getTime()
  return { at: start.getTime(), end: end.getTime(), name: new Intl.DateTimeFormat(language.value, { month: 'long', year: 'numeric' }).format(start), requests: data.value!.leads.filter(l => inside(l.createdAt)).length, joined: data.value!.clients.filter(c => inside(c.createdAt)).length, left: data.value!.clients.filter(c => inside(c.archivedAt)).length }
}).filter(m => m.end > at(data.value!.since)))
const sources = computed(() => {
  const leads = data.value!.leads.filter(l => at(l.createdAt) > Date.now() - 90 * DAY)
  return [...new Set([...props.visits, ...leads].map(x => x.source))].map(source => ({
    source, visits: props.visits.filter(v => v.source === source).reduce((n, v) => n + v.count, 0),
    requests: leads.filter(l => l.source === source).length, won: leads.filter(l => l.source === source && l.state === 'won').length,
  })).sort((a, b) => b.won - a.won || b.requests - a.requests || b.visits - a.visits)
})
const steps = computed(() => (['visits', 'requests', 'won'] as const).map(id => ({ id, n: sources.value.reduce((n, s) => n + s[id], 0) })))
const widest = computed(() => Math.max(1, ...steps.value.map(s => s.n)))
</script>

<template>
  <PageState :pending="status === 'pending'" :error="error" :has-data="!!data" @retry="refresh()">
    <div v-if="data" class="space-y-12">
      <dl class="grid grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-6">
        <div v-for="f in facts" :key="f.id" class="flex flex-col"><dt class="text-sm text-muted">{{ t(`numbers.${f.id}`) }}</dt><dd class="num text-3xl font-bold tracking-tight text-highlighted">{{ f.value }}</dd><dd class="text-sm text-toned text-pretty">{{ f.text }}</dd></div>
      </dl>
      <div class="grid gap-x-14 gap-y-12 lg:grid-cols-2">
        <WeekBars :bars="weeks" :label="t('numbers.workouts')" :date="shortDate"><span>{{ t('numbers.thisWeek') }}</span></WeekBars>
        <section>
          <h2 class="font-medium text-highlighted">{{ t('numbers.funnel') }}</h2>
          <ol class="mt-4 space-y-3">
            <li v-for="s in steps" :key="s.id"><p class="flex justify-between text-sm"><span class="text-toned">{{ t(`numbers.step.${s.id}`) }}</span><span class="num font-semibold text-highlighted">{{ number(s.n) }}</span></p><span aria-hidden="true" class="mt-1 block h-3 rounded-[4px] bg-(--ui-primary)" :style="{ width: `max(2px, ${s.n / widest * 100}%)` }" /></li>
          </ol>
        </section>
        <section>
          <h2 class="font-medium text-highlighted mb-2">{{ t('numbers.months') }}</h2>
          <table class="w-full">
            <thead class="text-sm text-muted"><tr class="border-b border-default"><th class="py-2 text-left font-medium">{{ t('numbers.month') }}</th><th v-for="k in ['requests', 'joined', 'left']" :key="k" class="py-2 text-right font-medium">{{ t(`numbers.col.${k}`) }}</th></tr></thead>
            <tbody><tr v-for="m in months" :key="m.at" class="border-b border-default"><th scope="row" class="py-2.5 text-left font-medium text-highlighted first-letter:uppercase"><span class="inline-block first-letter:uppercase">{{ m.name }}</span></th><td class="num text-right">{{ m.requests }}</td><td class="num text-right">{{ m.joined }}</td><td class="num text-right">{{ m.left }}</td></tr></tbody>
          </table>
        </section>
        <section>
          <h2 class="font-medium text-highlighted mb-2">{{ t('numbers.sources') }}</h2>
          <p v-if="!sources.length" class="text-muted">{{ t('numbers.noSources') }}</p>
          <table v-else class="w-full">
            <thead class="text-sm text-muted"><tr class="border-b border-default"><th class="py-2 text-left font-medium">{{ t('numbers.source') }}</th><th v-for="k in ['visits', 'requests', 'won']" :key="k" class="py-2 text-right font-medium">{{ t(`numbers.col.${k}`) }}</th></tr></thead>
            <tbody><tr v-for="s in sources" :key="s.source" class="border-b border-default"><th scope="row" class="py-2.5 text-left font-medium text-highlighted"><span class="inline-block first-letter:uppercase">{{ s.source }}</span></th><td class="num text-right">{{ s.visits }}</td><td class="num text-right">{{ s.requests }}</td><td class="num text-right">{{ s.won }}</td></tr></tbody>
          </table>
        </section>
      </div>
      <p class="text-sm text-muted max-w-prose">{{ t('numbers.how') }}</p>
    </div>
  </PageState>
</template>
