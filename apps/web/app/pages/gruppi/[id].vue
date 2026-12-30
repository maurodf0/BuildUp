<script setup lang="ts">
const { t } = useI18n()
const id = String(useRoute().params.id)
const { attempt } = useErrors()
const { longDate, relative, time } = useWhen()
const { data, error, status, refresh } = useFetch<GroupDetail>(`/api/v1/groups/${id}` as string, { key: `group-${id}` })
useRootTone(() => toneOf(id))
const upcoming = computed(() => data.value?.events.filter(e => !isOver(e)) ?? [])
const past = computed(() => data.value?.events.filter(isOver).toReversed() ?? [])
const allNext = ref(false)
/** L'appello si apre da solo sull'incontro più vicino a adesso. */
const opened = ref<string>()
const current = computed(() => opened.value ?? data.value?.events.toSorted((a, b) => Math.abs(a.startsAt - Date.now()) - Math.abs(b.startsAt - Date.now()))[0]?.id)
const mark = (e: CalendarEvent, clientId: string) => e.marks.find(m => m.clientId === clientId)
async function setPresent(e: CalendarEvent, clientId: string, present: boolean) {
  const found = mark(e, clientId)
  const before = found?.present ?? null
  const next = before === present ? null : present
  // Si vede subito, e torna com'era se il salvataggio non riesce.
  if (found) found.present = next
  else e.marks.push({ eventId: e.id, clientId, answer: null, present: next })
  const ok = await attempt(() => $fetch(`/api/v1/events/${e.id}/attendance` as string, { method: 'PUT', body: { present: { [clientId]: next } } }))
  if (!ok) mark(e, clientId)!.present = before
  await refresh()
}
async function allPresent(e: CalendarEvent) {
  const missing = data.value!.members.filter(m => (mark(e, m.id)?.present ?? null) === null)
  if (await attempt(() => $fetch(`/api/v1/events/${e.id}/attendance` as string, { method: 'PUT', body: { present: Object.fromEntries(missing.map(m => [m.id, true])) } }))) await refresh()
}
const unmarked = (e: CalendarEvent) => data.value!.members.filter(m => (mark(e, m.id)?.present ?? null) === null).length

const answersText = (e: CalendarEvent) => { const a = answersOf(e); return a.yes + a.no ? t('groups.answers', a) : t('groups.noAnswers') }

const choosing = ref(false)
const planning = ref(false)
const editing = ref<CalendarEvent>()
const applying = ref(false)
const deleting = ref(false)
const removing = ref<CalendarEvent>()
const inSeries = computed(() => removing.value ? data.value!.events.filter(e => e.seriesId === removing.value!.seriesId && e.startsAt > removing.value!.startsAt).length : 0)
async function removeEvent(next: boolean) {
  const e = removing.value!
  removing.value = undefined
  if (await attempt(() => $fetch(`/api/v1/events/${e.id}` as string, { method: 'DELETE', query: next ? { next: 1 } : {} }))) await refresh()
}
const patch = async (body: object) => { if (await attempt(() => $fetch(`/api/v1/groups/${id}` as string, { method: 'PATCH', body }))) await refresh() }
const remove = () => attempt(async () => { await $fetch(`/api/v1/groups/${id}` as string, { method: 'DELETE' }); clearNuxtData('groups'); await navigateTo('/gruppi') })
const { data: templates } = useFetch<{ id: string, name: string }[]>('/api/v1/programs', { key: 'templates', default: () => [] })
const NONE = 'none'
const plans = computed(() => [{ label: t('groups.noPlan'), value: NONE }, ...templates.value.map(p => ({ label: p.name, value: p.id }))])
const template = computed(() => data.value?.template?.id ?? NONE)
const without = computed(() => data.value?.members.filter(m => !m.hasProgram).length ?? 0)
const renaming = ref(false)
const name = ref('')
const menu = computed(() => [[
  { label: t('groups.rename'), icon: 'i-lucide-pencil', onSelect: () => { name.value = data.value!.name; renaming.value = true } },
  { label: t('groups.delete'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { deleting.value = true } },
]])
const lists = computed(() => [
  { id: 'next', title: t('groups.next'), empty: t('groups.noNext'), rows: allNext.value ? upcoming.value : upcoming.value.slice(0, 5) },
  { id: 'past', title: t('groups.past'), empty: '', rows: past.value },
].filter(l => l.rows.length || l.empty))
</script>

<template>
  <div>
    <PageState :pending="status === 'pending'" :error="error" :has-data="!!data" class="px-5 md:px-8 xl:px-12" @retry="refresh()">
      <template v-if="data">
        <header class="tone-field text-white px-5 md:px-8 xl:px-12 pt-6 pb-9">
          <NuxtLink to="/gruppi" class="inline-flex items-center gap-1.5 min-h-9 font-medium hover:underline underline-offset-4 focus-visible:outline-white"><UIcon name="i-lucide-arrow-left" class="size-4" />{{ t('nav.groups') }}</NuxtLink>
          <div class="mt-2 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
            <div>
              <h1 class="text-3xl md:text-4xl font-bold tracking-tight">{{ data.name }}</h1>
              <p class="num mt-1 text-lg">{{ data.members.length ? t('groups.count', { n: data.members.length }, data.members.length) : t('groups.nobody') }}</p>
            </div>
            <div class="flex gap-2">
              <UButton class="bg-white text-(--tone-deep) hover:bg-white/90" color="neutral" icon="i-lucide-calendar-plus" @click="editing = undefined; planning = true">{{ t('groups.addEvent') }}</UButton>
              <UDropdownMenu :items="menu"><UButton class="text-white hover:bg-white/15 focus-visible:outline-white" color="neutral" variant="ghost" icon="i-lucide-ellipsis" :aria-label="t('groups.more')" /></UDropdownMenu>
            </div>
          </div>
        </header>

        <div class="px-5 md:px-8 xl:px-12 py-8 grid grid-cols-[minmax(0,1fr)] gap-x-16 gap-y-12 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
          <div class="space-y-10">
            <section v-for="l in lists" :key="l.id" :aria-labelledby="l.id">
              <h2 :id="l.id" class="text-lg font-semibold text-highlighted mb-2">{{ l.title }}</h2>
              <p v-if="!l.rows.length" class="text-muted">{{ l.empty }}</p>
              <ul>
                <li v-for="e in l.rows" :key="e.id" class="border-t border-default first:border-0 py-1.5">
                  <div class="flex items-center gap-1">
                    <button type="button" class="flex-1 min-w-0 text-left rounded-xl px-3 -ml-3 py-2 hover:bg-muted transition-colors duration-100" :aria-expanded="current === e.id" @click="opened = current === e.id ? 'none' : e.id">
                      <span class="num block font-semibold text-highlighted first-letter:uppercase">{{ longDate(e.startsAt) }}, {{ time(e.startsAt) }}</span>
                      <span class="num block text-toned">{{ [e.title, t('groups.duration', { n: e.minutes }), e.place].filter(Boolean).join(', ') }}</span>
                      <span class="num block text-sm text-muted">{{ e.marks.some(m => m.present !== null) ? t('groups.cameOf', { n: e.marks.filter(m => m.present).length, total: data.members.length }, e.marks.filter(m => m.present).length) : answersText(e) }}</span>
                    </button>
                    <UButton variant="ghost" color="neutral" icon="i-lucide-pencil" :aria-label="t('groups.editOf', { when: longDate(e.startsAt) })" @click="editing = e; planning = true" />
                    <UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" :aria-label="t('groups.removeOf', { when: longDate(e.startsAt) })" @click="removing = e" />
                  </div>
                  <div v-if="current === e.id" class="pb-3">
                    <p v-if="!data.members.length" class="text-muted">{{ t('groups.nobodyText') }}</p>
                    <ul v-else>
                      <li v-for="m in data.members" :key="m.id" class="flex items-center gap-3 min-h-12">
                        <PersonBadge :id="m.id" :name="m.name" />
                        <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ m.name }}</span><span v-if="mark(e, m.id)?.answer || !canCall(e)" class="block text-sm text-toned">{{ t(`groups.said.${mark(e, m.id)?.answer ?? 'none'}`) }}</span></span>
                        <span v-if="canCall(e)" role="group" :aria-label="t('groups.rollOf', { name: m.name })" class="flex gap-1">
                          <button
                            v-for="v in [true, false]" :key="String(v)" type="button" :aria-pressed="mark(e, m.id)?.present === v" class="h-10 px-3.5 rounded-full text-sm font-medium transition-colors duration-100"
                            :class="mark(e, m.id)?.present === v ? v ? 'tone-button text-white' : 'bg-inverted text-inverted' : 'ring ring-inset ring-accented text-toned hover:bg-muted'" @click="setPresent(e, m.id, v)"
                          >
                            {{ t(v ? 'groups.present' : 'groups.absent') }}
                          </button>
                        </span>
                      </li>
                    </ul>
                    <UButton v-if="canCall(e) && unmarked(e) > 1" class="mt-2" variant="soft" icon="i-lucide-check-check" @click="allPresent(e)">{{ t('groups.allPresent', { n: unmarked(e) }) }}</UButton>
                  </div>
                </li>
              </ul>
              <UButton v-if="l.id === 'next' && upcoming.length > 5 && !allNext" class="mt-1 -ml-2" variant="ghost" color="neutral" @click="allNext = true">{{ t('groups.showAll', { n: upcoming.length }) }}</UButton>
            </section>
          </div>

          <div class="space-y-10">
            <section aria-labelledby="people">
              <div class="flex items-center justify-between gap-3 mb-1"><h2 id="people" class="text-lg font-semibold text-highlighted">{{ t('groups.people') }}</h2><UButton variant="soft" size="sm" icon="i-lucide-user-round-plus" @click="choosing = true">{{ t('groups.choose') }}</UButton></div>
              <p v-if="!data.members.length" class="text-muted">{{ t('groups.nobodyText') }}</p>
              <ul>
                <li v-for="m in data.members" :key="m.id" class="border-t border-default first:border-0">
                  <NuxtLink :to="`/clienti/${m.id}`" class="flex items-center gap-3 min-h-16 px-3 -mx-3 rounded-xl hover:bg-muted transition-colors duration-100">
                    <PersonBadge :id="m.id" :name="m.name" />
                    <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ m.name }}</span><span class="num block text-sm text-toned">{{ t('groups.workouts', { n: m.workouts }, m.workouts) }}{{ m.lastWorkoutAt ? `, ${t('groups.lastOne', { when: relative(m.lastWorkoutAt) })}` : '' }}</span></span>
                    <span v-if="m.marked" class="num w-24 shrink-0 text-sm text-toned"><MeterBar :value="m.present" :total="m.marked" class="text-(--ui-primary)" /><span class="mt-1 block text-right">{{ t('groups.times', { n: m.present, total: m.marked }) }}</span></span>
                  </NuxtLink>
                </li>
              </ul>
              <p v-if="data.members.some(m => m.marked)" class="mt-2 text-sm text-muted">{{ t('groups.window') }}</p>
            </section>
            <section aria-labelledby="plan">
              <h2 id="plan" class="text-lg font-semibold text-highlighted">{{ t('groups.plan') }}</h2>
              <p class="mt-1 mb-3 text-muted text-pretty">{{ t('groups.planText') }}</p>
              <USelect :items="plans" :model-value="template" :aria-label="t('groups.plan')" class="w-full" @update:model-value="v => patch({ templateId: v === NONE ? null : v })" />
              <div v-if="data.template" class="mt-3 flex flex-wrap gap-2">
                <UButton :disabled="!data.members.length" icon="i-lucide-send" @click="applying = true">{{ t('groups.give') }}</UButton>
                <UButton :to="`/schede/${data.template.id}`" variant="ghost" color="neutral" icon="i-lucide-pencil">{{ t('groups.openPlan') }}</UButton>
              </div>
              <p v-if="data.template && data.members.length" class="num mt-2 text-sm text-toned">{{ without ? t('groups.without', { n: without }, without) : t('groups.allHave') }}</p>
            </section>
          </div>
        </div>
        <GroupPeopleDialog v-if="choosing" v-model:open="choosing" :group-id="id" :members="data.members.map(m => m.id)" @saved="refresh()" />
        <EventDialog v-if="planning" v-model:open="planning" :group-id="id" :event="editing" :last="data.events.at(-1)" @saved="refresh()" />
        <ApplyDialog v-if="applying && data.template" v-model:open="applying" :source="data.template" :only="data.members.map(m => m.id)" @done="refresh()" />
        <ConfirmDialog v-model:open="deleting" :title="t('groups.deleteTitle', { name: data.name })" :text="t('groups.deleteText')" :action="t('groups.delete')" @confirm="remove" />
        <UModal :open="!!removing" :title="t('groups.removeTitle')" :description="removing ? `${longDate(removing.startsAt)}, ${time(removing.startsAt)}` : ''" @update:open="v => { if (!v) removing = undefined }">
          <template #footer>
            <UButton variant="ghost" color="neutral" @click="removing = undefined">{{ t('action.cancel') }}</UButton>
            <UButton v-if="inSeries" variant="outline" color="error" @click="removeEvent(true)">{{ t('groups.removeNext', { n: inSeries + 1 }) }}</UButton>
            <UButton color="error" @click="removeEvent(false)">{{ t('groups.removeOne') }}</UButton>
          </template>
        </UModal>
        <UModal v-model:open="renaming" :title="t('groups.rename')">
          <template #body><form id="rename-group" @submit.prevent="renaming = false; patch({ name })"><UFormField :label="t('groups.name')"><UInput v-model="name" class="w-full" required maxlength="80" autofocus /></UFormField></form></template>
          <template #footer><UButton variant="ghost" color="neutral" @click="renaming = false">{{ t('action.cancel') }}</UButton><UButton type="submit" form="rename-group">{{ t('action.save') }}</UButton></template>
        </UModal>
      </template>
    </PageState>
  </div>
</template>
