<script setup lang="ts">
import { plannedSets } from '@buildup/shared'

const { t } = useI18n()
const format = useFormat()
const today = useCoachData<CoachToday>('today')
const tasksOf = useCoachTasks()
useTone(() => undefined)
const found = computed(() => today.data ? tasksOf(today.data) : { tasks: [], elsewhere: 0 })
/** Una persona compare una volta sola, con tutto ciò che la riguarda. */
const groups = computed(() => [...Map.groupBy(found.value.tasks, x => x.id)].map(([id, list]) => ({ id, name: list[0]!.name, list })))
type Trained = CoachToday['trained'][number]
const count = (s: Trained) => Object.values(s.done).reduce((n, x) => n + x, 0)
const total = (s: Trained) => Math.max(count(s), s.day.blocks.flatMap(b => b.slots).reduce((n, x) => n + plannedSets(x), 0))
const answers = (e: CoachEvent) => ({ yes: e.marks.filter(m => m.answer === 'yes').length, no: e.marks.filter(m => m.answer === 'no').length })
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('nav.today')"><p class="num text-lg">{{ today.data ? t('coach.todo', { n: found.tasks.length }, found.tasks.length) : '' }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-6">
      <CoachState :source="today">
        <template v-if="today.data">
          <section v-if="today.data.events.length" class="mb-9" aria-labelledby="meetings">
            <h2 id="meetings" class="mb-2 text-xl font-semibold text-highlighted">{{ t('events.today') }}</h2>
            <NuxtLink v-for="e in today.data.events" :key="e.id" :to="`/coach/gruppi/${e.groupId}?incontro=${e.id}`" class="mb-2 flex items-center gap-4 min-h-18 px-5 py-2 rounded-3xl tone-button text-white active:brightness-90">
              <span class="num text-2xl font-bold">{{ format.time(e.startsAt) }}</span>
              <span class="flex-1 min-w-0"><span class="block text-lg font-semibold leading-snug">{{ e.group }}</span><span class="num block">{{ answers(e).yes + answers(e).no ? t('events.answers', answers(e)) : t('events.noAnswers') }}</span></span>
              <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0" />
            </NuxtLink>
          </section>

          <section aria-labelledby="todo">
            <h2 id="todo" class="sr-only">{{ t('coach.todoTitle') }}</h2>
            <p v-if="!groups.length" class="flex items-center gap-2 py-2 text-lg font-medium text-highlighted"><UIcon name="i-lucide-circle-check" class="size-6 text-(--done)" />{{ t(today.data.clients ? 'coach.allDone' : 'coach.noClients') }}</p>
            <ul>
              <li v-for="g in groups" :key="g.id" class="border-t border-default first:border-0 py-3">
                <NuxtLink :to="`/coach/clienti/${g.id}`" class="flex items-center min-h-12 text-lg font-semibold text-highlighted">{{ g.name }}</NuxtLink>
                <NuxtLink v-for="x in g.list" :key="x.key" :to="x.to" class="-mx-3 px-3 flex items-center gap-3 min-h-12 py-1.5 rounded-2xl active:bg-muted">
                  <UIcon :name="x.icon" class="size-5 shrink-0 text-(--selected-text)" /><span class="num flex-1 text-pretty">{{ x.text }}</span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
                </NuxtLink>
              </li>
            </ul>
            <p v-if="found.elsewhere" class="num mt-3 rounded-2xl bg-muted px-4 py-3 text-toned">{{ t('coach.elsewhere', { n: found.elsewhere }, found.elsewhere) }}</p>
          </section>

          <section v-if="today.data.trained.length" class="mt-9" aria-labelledby="trained">
            <h2 id="trained" class="mb-1 text-xl font-semibold text-highlighted">{{ t('coach.trained') }}</h2>
            <NuxtLink v-for="s in today.data.trained" :key="s.id" :to="`/coach/clienti/${s.clientId}`" class="flex items-center gap-4 min-h-18 py-2 border-t border-default first-of-type:border-0 active:bg-muted">
              <span class="flex-1 min-w-0"><span class="block text-lg font-medium leading-snug text-highlighted">{{ s.name }}</span><span class="num block text-sm text-toned">{{ s.day.name }}, {{ format.moment(new Date(s.startedAt).getTime()) }}</span></span>
              <span class="num text-right"><span class="block font-semibold text-highlighted">{{ t('coach.setsOf', { done: count(s), total: total(s) }) }}</span><span class="block text-sm" :class="s.status === 'active' ? 'font-medium text-(--selected-text)' : 'text-toned'">{{ t(`coach.session.${s.status}`) }}</span></span>
            </NuxtLink>
          </section>
        </template>
      </CoachState>
    </main>
  </div>
</template>
