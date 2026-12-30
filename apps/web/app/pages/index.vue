<script setup lang="ts">
import { rhythm } from '@buildup/shared'
import type { Area, Day, PhaseKind } from '@buildup/shared'

interface Person { id: string, name: string }
interface Today {
  clients: number
  waiting: Person[]
  idle: (Person & { lastWorkoutAt: string | null })[]
  trained: { id: string, clientId: string, name: string, day: Day, done: Record<string, number>, startedAt: string, status: string }[]
  checks: { id: string, clientId: string, name: string, title: string, submittedAt: string }[]
  rhythm: (Person & { times: number[] })[]
  renewals: { id: string, name: string, renewsOn: string }[]
  requests: { id: string, name: string, state: string, nextOn: string | null, createdAt: string }[]
  increases: (Person & { count: number })[]
  videos: { id: string, clientId: string, name: string, exercise: string, createdAt: string }[]
  packages: { id: string, clientId: string, name: string, title: string, left: number | null, due: string, state: 'ending' | 'finished' }[]
  pains: (Person & { clientId: string, exercise: string, area: Area, level: number, at: string })[]
  certificates: (Person & { on: string, expired: boolean })[]
  phases: (Person & { kind: PhaseKind, startsOn: string })[]
  slowing: (Person & { recent: number, before: number })[]
  expiring: { id: string, clientId: string, name: string, title: string, endsOn: string }[]
}
const { t } = useI18n()
const { date, decimal, longDate, number, relative, time } = useWhen()
const { data, error, status, refresh } = useFetch<Today>('/api/v1/today', { key: 'today' })
const todays = computed(() => data.value?.trained.filter(s => isoDay(new Date(s.startedAt)) === isoDay()) ?? [])
/** Due settimane di tutti, prima chi si è allenato di meno: è da lì che conviene guardare. */
const people = computed(() => (data.value?.rhythm ?? []).map((p) => {
  const weeks = rhythm(p.times, 2)
  const [last, now] = weeks.map(w => w.reduce((n, d) => n + d.count, 0)) as [number, number]
  return { ...p, weeks, last, now }
}).sort((a, b) => a.now + a.last - b.now - b.last))
const weekTotal = computed(() => people.value.reduce((n, p) => n + p.now, 0))
const allPeople = ref(false)
const todo = computed(() => data.value ? data.value.checks.length + data.value.idle.length + data.value.waiting.length + data.value.requests.length + data.value.increases.length + data.value.videos.length + first.value.length + slowing.value.length + deadlines.value.length : 0)
const first = computed(() => (data.value?.pains ?? []).map(p => ({ key: p.id, clientId: p.clientId, name: p.name, text: `${t(`area.${p.area}`)}, ${t(`start.level.${p.level}`)}: ${p.exercise}, ${relative(p.at)}` })))
const slowing = computed(() => (data.value?.slowing ?? []).map(p => ({ ...p, text: t('today.slowingText', { recent: number(p.recent), before: number(p.before) }) })))
/** Tutto ciò che ha una data, in un solo elenco: prima quello che scade prima. */
const deadlines = computed(() => {
  const d = data.value
  if (!d) return []
  return [
    ...d.phases.map(p => ({ key: `fase-${p.id}`, clientId: p.id, name: p.name, on: p.startsOn, text: t('today.phaseText', { name: t(`phase.${p.kind}`), when: relative(p.startsOn) }), to: `/clienti/${p.id}?vista=schede`, action: 'prepare' })),
    ...d.certificates.map(p => ({ key: `cert-${p.id}`, clientId: p.id, name: p.name, on: p.on, text: t(p.expired ? 'today.certificateExpired' : 'today.certificateText', { when: relative(p.on) }), to: `/clienti/${p.id}?vista=partenza`, action: 'open' })),
    ...d.expiring.map(p => ({ key: p.id, clientId: p.clientId, name: p.name, on: p.endsOn, text: `${p.title}, ${t('today.ends', { when: relative(p.endsOn) })}`, to: `/schede/${p.id}`, action: 'renew' })),
    ...d.packages.map(x => ({ key: x.id, clientId: x.clientId, name: x.name, on: isoDay(), text: `${x.title}, ${t(`packages.state.${x.state}`).toLowerCase()}${x.due === '0' ? '' : `, ${t('packages.due', { n: decimal(x.due) })}`}`, to: `/clienti/${x.clientId}?vista=note`, action: 'open' })),
    ...d.renewals.map(p => ({ key: `fine-${p.id}`, clientId: p.id, name: p.name, on: p.renewsOn, text: t('today.renews', { when: relative(p.renewsOn) }), to: `/clienti/${p.id}?vista=note`, action: 'open' })),
  ].sort((x, y) => x.on.localeCompare(y.on))
})
const total = (s: Today['trained'][number]) => s.day.blocks.flatMap(b => b.slots).reduce((n, x) => n + x.sets, 0)
const count = (s: Today['trained'][number]) => Object.values(s.done).reduce((n, x) => n + x, 0)
const row = 'group flex items-center gap-3 min-h-14 py-2 -mx-3 px-3 rounded-xl hover:bg-muted transition-colors duration-100'
</script>

<template>
  <div>
    <header class="tone-field text-white px-5 md:px-8 xl:px-12 pt-8 pb-24">
      <p class="font-medium first-letter:uppercase">{{ longDate(Date.now()) }}</p>
      <h1 class="mt-1 text-3xl md:text-4xl font-bold tracking-tight max-w-2xl">
        <template v-if="data">{{ data.clients === 0 ? t('today.start') : t('today.summary', { n: todays.length }, todays.length) }}</template>
        <template v-else>{{ t('nav.today') }}</template>
      </h1>
      <p v-if="data && (data.clients > 0 || data.requests.length)" class="mt-1 text-lg">{{ t('today.todo', { n: todo }, todo) }}</p>
    </header>

    <div class="px-5 md:px-8 xl:px-12 -mt-8 pb-12">
      <PageState :pending="status === 'pending'" :error="error" :has-data="!!data" @retry="refresh()">
        <template v-if="data">
          <EmptyState v-if="data.clients === 0 && !data.requests.length" :title="t('today.emptyTitle')" :text="t('today.emptyText')">
            <UButton to="/clienti?nuovo=1" icon="i-lucide-user-round-plus">{{ t('clients.add') }}</UButton>
            <UButton to="/schede" variant="outline" color="neutral">{{ t('today.seeTemplates') }}</UButton>
          </EmptyState>
          <div v-else class="grid grid-cols-[minmax(0,1fr)] gap-x-14 gap-y-10 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <section aria-labelledby="trained">
              <h2 id="trained" class="text-lg font-semibold text-highlighted mb-2">{{ t('today.trained') }}</h2>
              <p v-if="!data.trained.length" class="text-muted py-3">{{ t('today.noneTrained') }}</p>
              <ul>
                <li v-for="s in data.trained" :key="s.id">
                  <NuxtLink :to="`/clienti/${s.clientId}?vista=storico&sessione=${s.id}`" :class="row" class="!min-h-18">
                    <PersonBadge :id="s.clientId" :name="s.name" />
                    <span class="min-w-0 flex-1">
                      <span class="block font-semibold text-highlighted truncate">{{ s.name }}</span>
                      <span class="block text-sm text-muted truncate">{{ s.day.name }} · {{ relative(s.startedAt) }}, {{ time(s.startedAt) }}</span>
                    </span>
                    <WorkoutStack :day="s.day" :done="s.done" small :data-tone="toneOf(s.clientId)" class="hidden sm:block w-28 text-(--ui-primary)" />
                    <span class="num text-sm text-right w-24 shrink-0">
                      <span class="block font-semibold text-highlighted">{{ t('today.sets', { done: count(s), total: total(s) }) }}</span>
                      <span class="block" :class="s.status === 'active' ? 'text-(--selected-text) font-medium' : 'text-muted'">{{ t(`session.${s.status}`) }}</span>
                    </span>
                  </NuxtLink>
                </li>
              </ul>
              <section v-if="people.length" class="mt-11" aria-labelledby="rhythm">
                <div class="flex flex-wrap items-baseline justify-between gap-x-4 mb-3"><h2 id="rhythm" class="text-lg font-semibold text-highlighted">{{ t('today.rhythm') }}</h2><p class="num text-sm text-muted">{{ t('today.weekTotal', { n: weekTotal }, weekTotal) }}</p></div>
                <ul>
                  <li v-for="p in allPeople ? people : people.slice(0, 8)" :key="p.id">
                    <NuxtLink :to="`/clienti/${p.id}`" :class="row" class="flex-wrap sm:flex-nowrap">
                      <PersonBadge :id="p.id" :name="p.name" />
                      <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ p.name }}</span><span class="num block text-sm text-muted">{{ t('today.compare', { now: p.now, last: p.last }) }}</span></span>
                      <span :data-tone="toneOf(p.id)" class="flex gap-3 max-sm:w-full max-sm:pl-12" aria-hidden="true">
                        <span v-for="w in p.weeks" :key="w[0]!.at" class="flex gap-1"><span v-for="d in w" :key="d.at" :title="date(d.at)" class="size-4 rounded-[5px]" :class="[d.count ? 'bg-(--ui-primary)' : d.state === 'future' ? 'bg-muted' : 'bg-accented', { 'outline-2 outline-offset-1 outline-(--ui-border-accented)': d.state === 'today' }]" /></span>
                      </span>
                    </NuxtLink>
                  </li>
                </ul>
                <UButton v-if="people.length > 8 && !allPeople" class="mt-1 -ml-2" variant="ghost" color="neutral" @click="allPeople = true">{{ t('today.showAll', { n: people.length }) }}</UButton>
              </section>
            </section>

            <div class="space-y-9">
              <p v-if="!todo" class="flex items-center gap-2 font-medium text-highlighted"><UIcon name="i-lucide-circle-check" class="size-5 text-(--done)" />{{ t('today.allDone') }}</p>
              <section v-if="first.length" aria-labelledby="pains">
                <h2 id="pains" class="text-lg font-semibold text-highlighted mb-1">{{ t('today.pains') }}</h2>
                <NuxtLink v-for="p in first" :key="p.key" :to="`/clienti/${p.clientId}?vista=partenza`" :class="row">
                  <PersonBadge :id="p.clientId" :name="p.name" />
                  <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ p.name }}</span><span class="block text-sm text-muted">{{ p.text }}</span></span>
                  <span class="text-sm font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t('today.open') }}</span>
                </NuxtLink>
              </section>
              <section v-if="data.requests.length" aria-labelledby="requests">
                <h2 id="requests" class="text-lg font-semibold text-highlighted mb-1">{{ t('today.requests') }}</h2>
                <NuxtLink v-for="r in data.requests" :key="r.id" :to="`/crescita?richiesta=${r.id}`" :class="row">
                  <PersonBadge :id="r.id" :name="r.name" />
                  <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ r.name }}</span><span class="block text-sm text-muted truncate">{{ r.state === 'new' ? t('today.wrote', { when: relative(r.createdAt) }) : t('growth.recall', { when: relative(r.nextOn!) }) }}</span></span>
                  <span class="text-sm font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t('today.reply') }}</span>
                </NuxtLink>
              </section>
              <section v-if="data.checks.length" aria-labelledby="checks">
                <h2 id="checks" class="text-lg font-semibold text-highlighted mb-1">{{ t('today.checks') }}</h2>
                <NuxtLink v-for="c in data.checks" :key="c.id" :to="`/clienti/${c.clientId}?vista=check`" :class="row">
                  <PersonBadge :id="c.clientId" :name="c.name" />
                  <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ c.name }}</span><span class="block text-sm text-muted truncate">{{ c.title }}, {{ relative(c.submittedAt) }}</span></span>
                  <span class="text-sm font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t('today.reply') }}</span>
                </NuxtLink>
              </section>
              <section v-if="data.increases.length" aria-labelledby="increases">
                <h2 id="increases" class="text-lg font-semibold text-highlighted mb-1">{{ t('today.increases') }}</h2>
                <NuxtLink v-for="x in data.increases" :key="x.id" :to="`/clienti/${x.id}`" :class="row">
                  <PersonBadge :id="x.id" :name="x.name" />
                  <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ x.name }}</span><span class="block text-sm text-muted truncate">{{ t('today.increaseCount', { n: x.count }, x.count) }}</span></span>
                  <span class="text-sm font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t('today.confirm') }}</span>
                </NuxtLink>
              </section>
              <section v-if="data.videos.length" aria-labelledby="videos">
                <h2 id="videos" class="text-lg font-semibold text-highlighted mb-1">{{ t('today.videos') }}</h2>
                <NuxtLink v-for="x in data.videos" :key="x.id" :to="`/clienti/${x.clientId}?vista=check`" :class="row">
                  <PersonBadge :id="x.clientId" :name="x.name" />
                  <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ x.name }}</span><span class="block text-sm text-muted truncate">{{ x.exercise }}, {{ relative(x.createdAt) }}</span></span>
                  <span class="text-sm font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t('today.watch') }}</span>
                </NuxtLink>
              </section>
              <section v-if="data.idle.length" aria-labelledby="idle">
                <h2 id="idle" class="text-lg font-semibold text-highlighted mb-1">{{ t('today.idle') }}</h2>
                <NuxtLink v-for="p in data.idle" :key="p.id" :to="`/clienti/${p.id}`" :class="row">
                  <PersonBadge :id="p.id" :name="p.name" />
                  <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ p.name }}</span><span class="block text-sm text-muted">{{ p.lastWorkoutAt ? t('today.lastWorkout', { when: relative(p.lastWorkoutAt) }) : t('today.neverTrained') }}</span></span>
                  <span class="text-sm font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t('today.open') }}</span>
                </NuxtLink>
              </section>
              <section v-if="slowing.length" aria-labelledby="slowing">
                <h2 id="slowing" class="text-lg font-semibold text-highlighted mb-1">{{ t('today.slowing') }}</h2>
                <NuxtLink v-for="p in slowing" :key="p.id" :to="`/clienti/${p.id}`" :class="row">
                  <PersonBadge :id="p.id" :name="p.name" />
                  <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ p.name }}</span><span class="num block text-sm text-muted">{{ p.text }}</span></span>
                  <span class="text-sm font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t('today.open') }}</span>
                </NuxtLink>
              </section>
              <section v-if="deadlines.length" aria-labelledby="deadlines">
                <h2 id="deadlines" class="text-lg font-semibold text-highlighted mb-1">{{ t('today.deadlines') }}</h2>
                <NuxtLink v-for="p in deadlines" :key="p.key" :to="p.to" :class="row">
                  <PersonBadge :id="p.clientId" :name="p.name" />
                  <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ p.name }}</span><span class="num block text-sm text-muted">{{ p.text }}</span></span>
                  <span class="text-sm font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t(`today.${p.action}`) }}</span>
                </NuxtLink>
              </section>
              <section v-if="data.waiting.length" aria-labelledby="waiting">
                <h2 id="waiting" class="text-lg font-semibold text-highlighted mb-1">{{ t('today.waiting') }}</h2>
                <NuxtLink v-for="p in data.waiting" :key="p.id" :to="`/clienti/${p.id}?invita=1`" :class="row">
                  <PersonBadge :id="p.id" :name="p.name" />
                  <span class="min-w-0 flex-1 font-medium text-highlighted truncate">{{ p.name }}</span>
                  <span class="text-sm font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t('today.invite') }}</span>
                </NuxtLink>
              </section>
            </div>
          </div>
        </template>
      </PageState>
    </div>
  </div>
</template>
