<script setup lang="ts">
import type { Day } from '@buildup/shared'

interface Person { id: string, name: string }
interface Today {
  clients: number
  waiting: Person[]
  idle: (Person & { lastWorkoutAt: string | null })[]
  trained: { id: string, clientId: string, name: string, day: Day, done: Record<string, number>, startedAt: string, status: string }[]
  checks: { id: string, clientId: string, name: string, title: string, submittedAt: string }[]
  expiring: { id: string, clientId: string, name: string, title: string, endsOn: string }[]
}
const { t } = useI18n()
const { longDate, relative, time } = useWhen()
const { data, error, status, refresh } = useFetch<Today>('/api/v1/today', { key: 'today' })
const todays = computed(() => data.value?.trained.filter(s => isoDay(new Date(s.startedAt)) === isoDay()) ?? [])
const todo = computed(() => data.value ? data.value.checks.length + data.value.idle.length + data.value.expiring.length + data.value.waiting.length : 0)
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
      <p v-if="data && data.clients > 0" class="mt-1 text-lg">{{ t('today.todo', { n: todo }, todo) }}</p>
    </header>

    <div class="px-5 md:px-8 xl:px-12 -mt-8 pb-12">
      <PageState :pending="status === 'pending'" :error="error" :has-data="!!data" @retry="refresh()">
        <template v-if="data">
          <EmptyState v-if="data.clients === 0" :title="t('today.emptyTitle')" :text="t('today.emptyText')">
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
            </section>

            <div class="space-y-9">
              <p v-if="!todo" class="flex items-center gap-2 font-medium text-highlighted"><UIcon name="i-lucide-circle-check" class="size-5 text-(--done)" />{{ t('today.allDone') }}</p>
              <section v-if="data.checks.length" aria-labelledby="checks">
                <h2 id="checks" class="text-lg font-semibold text-highlighted mb-1">{{ t('today.checks') }}</h2>
                <NuxtLink v-for="c in data.checks" :key="c.id" :to="`/clienti/${c.clientId}?vista=check`" :class="row">
                  <PersonBadge :id="c.clientId" :name="c.name" />
                  <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ c.name }}</span><span class="block text-sm text-muted truncate">{{ c.title }}, {{ relative(c.submittedAt) }}</span></span>
                  <span class="text-sm font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t('today.reply') }}</span>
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
              <section v-if="data.expiring.length" aria-labelledby="expiring">
                <h2 id="expiring" class="text-lg font-semibold text-highlighted mb-1">{{ t('today.expiring') }}</h2>
                <NuxtLink v-for="p in data.expiring" :key="p.id" :to="`/schede/${p.id}`" :class="row">
                  <PersonBadge :id="p.clientId" :name="p.name" />
                  <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ p.name }}</span><span class="block text-sm text-muted truncate">{{ p.title }}, {{ t('today.ends', { when: relative(p.endsOn) }) }}</span></span>
                  <span class="text-sm font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t('today.renew') }}</span>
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
