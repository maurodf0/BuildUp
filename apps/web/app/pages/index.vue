<script setup lang="ts">
import { plannedSets, rhythm } from '@buildup/shared'
import { NuxtLink } from '#components'
import { useLocalStorage } from '@vueuse/core'
import type { Area, Day, PhaseKind } from '@buildup/shared'
import type { Steps } from '~/components/FirstSteps.vue'

interface Person { id: string, name: string }
interface Today {
  steps: Steps
  events: CalendarEvent[]
  reviews: (Person & { sentAt: string })[]
  clients: number
  waiting: Person[]
  idle: (Person & { lastWorkoutAt: string | null })[]
  trained: { id: string, clientId: string, name: string, day: Day, done: Record<string, number>, startedAt: string, status: string }[]
  checks: { id: string, clientId: string, name: string, title: string, submittedAt: string }[]
  rhythm: (Person & { times: number[] })[]
  renewals: { id: string, name: string, renewsOn: string }[]
  requests: { id: string, name: string, state: string, nextOn: string | null, createdAt: string }[]
  increases: (Person & { count: number })[]
  tests: (ClientTest & { clientId: string, client: string })[]
  videos: { id: string, clientId: string, name: string, exercise: string, createdAt: string }[]
  packages: { id: string, clientId: string, name: string, title: string, left: number | null, due: string, state: 'ending' | 'finished' }[]
  pains: (Person & { clientId: string, exercise: string, area: Area, level: number, at: string })[]
  certificates: (Person & { on: string, expired: boolean })[]
  phases: (Person & { kind: PhaseKind, startsOn: string })[]
  slowing: (Person & { recent: number, before: number })[]
  stalls: (Person & { exercises: string[] })[]
  jumps: (Person & { kind: 'sets' | 'volume', at: number, value: number, usual: number })[]
  paths: (Person & { title: string, programId: string | null, on: string, state: 'late' | 'ending' })[]
  expiring: { id: string, clientId: string, name: string, title: string, endsOn: string }[]
}
const { t } = useI18n()
const { date, decimal, longDate, number, relative, shortDate, time } = useWhen()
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
type Kind = 'reply' | 'loads' | 'dates' | 'contact'
interface Task { key: string, id: string, name: string, kind: Kind, icon: string, text: string, to: string, action: string, on?: string }
/** Tutto ciò che aspetta il coach, già in ordine di urgenza: prima chi ha male, poi chi aspetta una risposta. */
const tasks = computed<Task[]>(() => {
  const d = data.value
  if (!d) return []
  const dates: Task[] = [
    ...d.paths.map(p => ({ key: `percorso-${p.id}`, id: p.id, name: p.name, on: p.on, icon: 'i-lucide-route', text: t(`today.path.${p.state}`, { name: p.title, when: relative(p.on) }), to: p.programId ? `/schede/${p.programId}` : `/clienti/${p.id}?vista=schede`, action: p.state === 'late' ? 'complete' : 'open' })),
    ...d.phases.map(p => ({ key: `fase-${p.id}`, id: p.id, name: p.name, on: p.startsOn, icon: 'i-lucide-calendar-range', text: t('today.phaseText', { name: t(`phase.${p.kind}`), when: relative(p.startsOn) }), to: `/clienti/${p.id}?vista=schede`, action: 'prepare' })),
    ...d.certificates.map(p => ({ key: `cert-${p.id}`, id: p.id, name: p.name, on: p.on, icon: 'i-lucide-file-heart', text: t(p.expired ? 'today.certificateExpired' : 'today.certificateText', { when: relative(p.on) }), to: `/clienti/${p.id}?vista=partenza`, action: 'open' })),
    ...d.expiring.map(p => ({ key: p.id, id: p.clientId, name: p.name, on: p.endsOn, icon: 'i-lucide-calendar-clock', text: `${p.title}, ${t('today.ends', { when: relative(p.endsOn) })}`, to: `/schede/${p.id}`, action: 'renew' })),
    ...d.packages.map(x => ({ key: x.id, id: x.clientId, name: x.name, on: isoDay(), icon: 'i-lucide-ticket', text: `${x.title}, ${t(`packages.state.${x.state}`).toLowerCase()}${x.due === '0' ? '' : `, ${t('packages.due', { n: decimal(x.due) })}`}`, to: `/clienti/${x.clientId}?vista=note`, action: 'open' })),
    ...d.renewals.map(p => ({ key: `fine-${p.id}`, id: p.id, name: p.name, on: p.renewsOn, icon: 'i-lucide-flag', text: t('today.renews', { when: relative(p.renewsOn) }), to: `/clienti/${p.id}?vista=note`, action: 'open' })),
  ].map(x => ({ ...x, kind: 'dates' as const })).sort((x, y) => x.on.localeCompare(y.on))
  return [
    ...d.pains.map(p => ({ key: p.id, id: p.clientId, name: p.name, kind: 'reply' as const, icon: 'i-lucide-bandage', text: `${t(`area.${p.area}`)}, ${t(`start.level.${p.level}`)}: ${p.exercise}, ${relative(p.at)}`, to: `/clienti/${p.clientId}?vista=partenza`, action: 'open' })),
    ...d.requests.map(r => ({ key: r.id, id: r.id, name: r.name, kind: 'reply' as const, icon: 'i-lucide-mail', text: r.state === 'new' ? t('today.wrote', { when: relative(r.createdAt) }) : t('growth.recall', { when: relative(r.nextOn!) }), to: `/crescita?richiesta=${r.id}`, action: 'reply' })),
    ...d.checks.map(c => ({ key: c.id, id: c.clientId, name: c.name, kind: 'reply' as const, icon: 'i-lucide-clipboard-check', text: `${c.title}, ${relative(c.submittedAt)}`, to: `/clienti/${c.clientId}?vista=check`, action: 'reply' })),
    ...d.videos.map(x => ({ key: x.id, id: x.clientId, name: x.name, kind: 'reply' as const, icon: 'i-lucide-video', text: t('today.videoText', { name: x.exercise, when: relative(x.createdAt) }), to: `/clienti/${x.clientId}?vista=check`, action: 'watch' })),
    ...d.reviews.map(r => ({ key: `recensione-${r.id}`, id: r.id, name: r.name, kind: 'reply' as const, icon: 'i-lucide-quote', text: t('today.reviewText', { when: relative(r.sentAt) }), to: `/clienti/${r.id}?vista=note`, action: 'read' })),
    ...d.tests.map(x => ({ key: `test-${x.sessionId}-${x.slotId}`, id: x.clientId, name: x.client, kind: 'loads' as const, icon: 'i-lucide-weight', text: t('today.testText', { name: x.exercise, kg: decimal(x.to) }), to: `/clienti/${x.clientId}`, action: 'confirm' })),
    ...d.increases.map(x => ({ key: `carichi-${x.id}`, id: x.id, name: x.name, kind: 'loads' as const, icon: 'i-lucide-trending-up', text: t('today.increaseCount', { n: x.count }, x.count), to: `/clienti/${x.id}`, action: 'confirm' })),
    ...d.stalls.map(x => ({ key: `fermi-${x.id}`, id: x.id, name: x.name, kind: 'loads' as const, icon: 'i-lucide-move-right', text: t('today.stallText', { names: x.exercises.slice(0, 2).join(', '), n: x.exercises.length - 2 }, x.exercises.length), to: `/clienti/${x.id}`, action: 'confirm' })),
    ...d.jumps.map(x => ({ key: `salto-${x.id}`, id: x.id, name: x.name, kind: 'loads' as const, icon: 'i-lucide-chart-no-axes-column-increasing', text: t(`load.jump.${x.kind}`, { value: number(x.value), usual: number(x.usual), when: shortDate(x.at) }), to: `/clienti/${x.id}?vista=progressi`, action: 'open' })),
    ...d.idle.map(p => ({ key: `fermo-${p.id}`, id: p.id, name: p.name, kind: 'contact' as const, icon: 'i-lucide-moon', text: p.lastWorkoutAt ? t('today.lastWorkout', { when: relative(p.lastWorkoutAt) }) : t('today.neverTrained'), to: `/clienti/${p.id}`, action: 'open' })),
    ...d.slowing.map(p => ({ key: `rallenta-${p.id}`, id: p.id, name: p.name, kind: 'contact' as const, icon: 'i-lucide-trending-down', text: t('today.slowingText', { recent: number(p.recent), before: number(p.before) }), to: `/clienti/${p.id}`, action: 'open' })),
    ...dates,
    ...d.waiting.map(p => ({ key: `invito-${p.id}`, id: p.id, name: p.name, kind: 'contact' as const, icon: 'i-lucide-send', text: t('today.waiting'), to: `/clienti/${p.id}?invita=1`, action: 'invite' })),
  ]
})
const KINDS: Kind[] = ['reply', 'loads', 'dates', 'contact']
const picked = ref<Kind>()
// Risolta l'ultima cosa di un tipo, il filtro si toglie da solo: non resta un elenco vuoto.
const kind = computed(() => tasks.value.some(x => x.kind === picked.value) ? picked.value : undefined)
const filters = computed(() => [{ id: undefined, label: t('today.all'), n: tasks.value.length }, ...KINDS.map(id => ({ id, label: t(`today.kind.${id}`), n: tasks.value.filter(x => x.kind === id).length })).filter(x => x.n)])
/** Una persona compare una volta sola, con tutto ciò che la riguarda. */
const groups = computed(() => [...Map.groupBy(tasks.value.filter(x => !kind.value || x.kind === kind.value), x => x.id)].map(([id, list]) => ({ id, name: list[0]!.name, list })))
const SHORT = 4
const open = ref(new Set<string>())
const isPerson = (id: string) => !data.value?.requests.some(r => r.id === id)
const count = (s: Today['trained'][number]) => Object.values(s.done).reduce((n, x) => n + x, 0)
const total = (s: Today['trained'][number]) => Math.max(count(s), s.day.blocks.flatMap(b => b.slots).reduce((n, x) => n + plannedSets(x), 0))
/* Primi passi: spariscono quando sono finiti, o quando il coach li nasconde. */
const hidden = useLocalStorage('buildup-steps-hidden', '')
const showSteps = computed(() => { const s = data.value?.steps; return !!s && !(s.client && s.program && s.published && s.invited) && (!s.client || !hidden.value) })
const row = 'group flex items-center gap-3 min-h-11 py-1.5 -mx-3 px-3 rounded-xl hover:bg-muted transition-colors duration-100'
</script>

<template>
  <div>
    <header class="tone-field text-white px-5 md:px-8 xl:px-12 pt-8 pb-20">
      <div class="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div>
          <p class="font-medium first-letter:uppercase">{{ longDate(Date.now()) }}</p>
          <h1 class="mt-1 text-3xl md:text-4xl font-bold tracking-tight max-w-2xl">
            <template v-if="data">{{ data.clients === 0 ? t('today.start') : t('today.summary', { n: todays.length }, todays.length) }}</template>
            <template v-else>{{ t('nav.today') }}</template>
          </h1>
          <p v-if="data && (data.clients > 0 || data.requests.length)" class="mt-1 text-lg">{{ t('today.todo', { n: tasks.length }, tasks.length) }}</p>
        </div>
      </div>
    </header>

    <div class="px-5 md:px-8 xl:px-12 -mt-4 pb-12">
      <PageState :pending="status === 'pending'" :error="error" :has-data="!!data" @retry="refresh()">
        <template v-if="data">
          <FirstSteps v-if="showSteps" :steps="data.steps" class="pt-8" @hide="hidden = '1'" />
          <div v-if="data.clients > 0 || data.requests.length" class="grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-12 xl:grid-cols-[minmax(0,1fr)_25rem]">
            <section aria-labelledby="todo">
              <h2 id="todo" class="sr-only">{{ t('today.todoTitle') }}</h2>
              <p v-if="!tasks.length" class="flex items-center gap-2 py-3 text-lg font-medium text-highlighted"><UIcon name="i-lucide-circle-check" class="size-6 text-(--done)" />{{ t('today.allDone') }}</p>
              <template v-else>
                <div v-if="filters.length > 2" role="group" :aria-label="t('today.filter')" class="flex flex-wrap gap-1.5 mb-4">
                  <button v-for="f in filters" :key="f.label" type="button" :aria-pressed="kind === f.id" class="num h-10 px-4 rounded-full font-medium transition-colors duration-100" :class="kind === f.id ? 'tone-button text-white' : 'text-toned hover:bg-muted'" @click="picked = f.id">{{ f.label }} <span :class="kind === f.id ? '' : 'text-muted'">{{ f.n }}</span></button>
                </div>
                <ul>
                  <li v-for="g in groups" :key="g.id" class="grid gap-x-6 border-t border-default py-3 md:grid-cols-[14rem_minmax(0,1fr)]">
                    <component :is="isPerson(g.id) ? NuxtLink : 'p'" :to="isPerson(g.id) ? `/clienti/${g.id}` : undefined" class="flex items-center gap-3 h-11 min-w-0 font-semibold text-highlighted" :class="{ 'hover:underline underline-offset-4': isPerson(g.id) }"><PersonBadge :id="g.id" :name="g.name" /><span class="truncate">{{ g.name }}</span></component>
                    <ul>
                      <li v-for="x in open.has(g.id) ? g.list : g.list.slice(0, SHORT)" :key="x.key">
                        <NuxtLink :to="x.to" class="group flex items-center gap-3 min-h-11 py-1.5 px-3 -mx-3 rounded-xl hover:bg-muted transition-colors duration-100">
                          <UIcon :name="x.icon" class="size-5 shrink-0 text-(--selected-text)" />
                          <span class="num min-w-0 flex-1 text-pretty"><span class="sr-only">{{ g.name }}: </span>{{ x.text }}</span>
                          <span class="shrink-0 font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t(`today.${x.action}`) }}</span>
                        </NuxtLink>
                      </li>
                      <li v-if="g.list.length > SHORT && !open.has(g.id)"><button type="button" class="num h-10 px-3 -mx-3 rounded-xl font-medium text-toned hover:bg-muted" :aria-label="t('today.moreOf', { n: g.list.length - SHORT, name: g.name })" @click="open.add(g.id)">{{ t('today.more', { n: g.list.length - SHORT }, g.list.length - SHORT) }}</button></li>
                    </ul>
                  </li>
                </ul>
              </template>
            </section>

            <div class="space-y-11">
              <section v-if="data.events.length" aria-labelledby="meetings">
                <h2 id="meetings" class="text-lg font-semibold text-highlighted mb-1">{{ t('groups.today') }}</h2>
                <ul>
                  <li v-for="e in data.events" :key="e.id" :data-tone="toneOf(e.groupId)">
                    <NuxtLink :to="`/gruppi/${e.groupId}`" :class="row">
                      <span class="num w-28 shrink-0 font-semibold text-(--selected-text)">{{ relative(e.startsAt) }} {{ time(e.startsAt) }}</span>
                      <span class="min-w-0 flex-1"><span class="block truncate font-medium text-highlighted">{{ e.group }}</span><span class="num block truncate text-sm text-toned">{{ [answersOf(e).yes + answersOf(e).no ? t('groups.answers', answersOf(e)) : t('groups.noAnswers'), e.place].filter(Boolean).join(', ') }}</span></span>
                    </NuxtLink>
                  </li>
                </ul>
              </section>
              <section v-if="people.length" aria-labelledby="rhythm">
                <h2 id="rhythm" class="text-lg font-semibold text-highlighted">{{ t('today.rhythm') }}</h2>
                <p class="num mb-2 text-muted">{{ t('today.weekTotal', { n: weekTotal }, weekTotal) }}</p>
                <ul>
                  <li v-for="p in allPeople ? people : people.slice(0, 8)" :key="p.id">
                    <NuxtLink :to="`/clienti/${p.id}`" :class="row">
                      <span class="min-w-0 flex-1 truncate font-medium text-highlighted">{{ p.name }}</span>
                      <span class="sr-only">{{ t('today.compare', { now: p.now, last: p.last }) }}</span>
                      <span :data-tone="toneOf(p.id)" class="flex gap-2.5" aria-hidden="true">
                        <span v-for="w in p.weeks" :key="w[0]!.at" class="flex gap-[3px]"><span v-for="d in w" :key="d.at" :title="date(d.at)" class="w-3.5 h-6 rounded-[5px]" :class="[d.count ? 'tone-button' : d.state === 'future' ? 'bg-muted' : 'bg-accented', { 'outline-2 outline-offset-1 outline-(--ui-border-accented)': d.state === 'today' }]" /></span>
                      </span>
                    </NuxtLink>
                  </li>
                </ul>
                <UButton v-if="people.length > 8 && !allPeople" class="mt-1 -ml-2" variant="ghost" color="neutral" @click="allPeople = true">{{ t('today.showAll', { n: people.length }) }}</UButton>
              </section>
              <section aria-labelledby="trained">
                <h2 id="trained" class="text-lg font-semibold text-highlighted mb-1">{{ t('today.trained') }}</h2>
                <p v-if="!data.trained.length" class="text-muted">{{ t('today.noneTrained') }}</p>
                <ul>
                  <li v-for="s in data.trained" :key="s.id">
                    <NuxtLink :to="`/clienti/${s.clientId}?vista=storico&sessione=${s.id}`" :class="row" class="!min-h-16">
                      <span class="min-w-0 flex-1">
                        <span class="block font-medium text-highlighted truncate">{{ s.name }}</span>
                        <span class="block text-sm text-muted truncate">{{ s.day.name }}, {{ relative(s.startedAt) }} {{ time(s.startedAt) }}</span>
                      </span>
                      <MeterBar :value="count(s)" :total="total(s)" :data-tone="toneOf(s.clientId)" class="w-20 shrink-0 text-(--ui-primary)" />
                      <span class="num text-sm text-right w-20 shrink-0">
                        <span class="block font-semibold text-highlighted">{{ t('today.sets', { done: count(s), total: total(s) }) }}</span>
                        <span class="block" :class="s.status === 'active' ? 'text-(--selected-text) font-medium' : 'text-muted'">{{ t(`session.${s.status}`) }}</span>
                      </span>
                    </NuxtLink>
                  </li>
                </ul>
              </section>
            </div>
          </div>
        </template>
      </PageState>
    </div>
  </div>
</template>
