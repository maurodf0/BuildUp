<script setup lang="ts">
import { bestSet, daySlots, sourceName } from '@buildup/shared'
import { useDebounceFn } from '@vueuse/core'

type Session = ClientSession
const VIEWS = ['panoramica', 'schede', 'storico', 'progressi', 'calorie', 'check', 'note'] as const
type View = typeof VIEWS[number]

const { t } = useI18n()
const route = useRoute()
const id = String(route.params.id)
const { attempt } = useErrors()
const { relative, date, longDate, set: setText, decimal } = useWhen()
const { data, error, status, refresh } = useFetch<ClientDetail>(`/api/v1/clients/${id}`, { key: `client-${id}` })
useRootTone(() => toneOf(id))
const view = computed<View>(() => VIEWS.find(v => v === route.query.vista) ?? 'panoramica')
/** Sul telefono le sezioni scorrono: quella aperta deve restare in vista. */
const tabs = useTemplateRef<HTMLElement>('tabs')
watch([view, tabs], () => tabs.value?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }), { flush: 'post' })
const inviting = ref(route.query.invita === '1')
const programming = ref(false)
const deleting = ref(false)

/* Storico */
const exerciseIn = (s: Session, slotId: string, exerciseId: string) => s.snapshot.exercises.find(e => e.id === (s.slots[slotId]?.substituteId ?? exerciseId))
const setsOf = (s: Session, slotId: string) => s.sets.filter(x => x.slotId === slotId).sort((a, b) => a.setIndex - b.setIndex)
const minutes = (s: Session) => s.endedAt ? Math.max(1, Math.round((s.endedAt - s.startedAt) / 60_000)) : undefined
const doneOf = (s: Session) => Object.fromEntries(daySlots(s.snapshot.day).map(x => [x.id, setsOf(s, x.id).length]))
const openSession = ref(typeof route.query.sessione === 'string' ? route.query.sessione : undefined)
watch(() => route.query.sessione, (v) => { if (typeof v === 'string') openSession.value = v })

/* Progressi: la serie migliore di ogni allenamento, per esercizio. */
const lifts = computed(() => {
  const found = new Map<string, ClientLift>()
  for (const s of [...data.value?.sessions ?? []].reverse()) {
    for (const [exerciseId, sets] of Map.groupBy(s.sets.filter(x => x.weightKg !== null), x => x.exerciseId)) {
      const best = bestSet(sets)!
      const entry = found.get(exerciseId) ?? { id: exerciseId, name: s.snapshot.exercises.find(e => e.id === exerciseId)?.name ?? exerciseId, points: [], best, bestAt: s.startedAt }
      entry.points.push({ at: s.startedAt, value: Number(best.weightKg) })
      if (bestSet([entry.best, best]) === best) Object.assign(entry, { best, bestAt: s.startedAt })
      found.set(exerciseId, entry)
    }
  }
  return [...found.values()].sort((a, b) => b.points.length - a.points.length)
})
const chosen = ref(typeof route.query.esercizio === 'string' ? route.query.esercizio : undefined)
watch(() => route.query.esercizio, (v) => { if (typeof v === 'string') chosen.value = v })
const lift = computed(() => lifts.value.find(l => l.id === chosen.value) ?? lifts.value[0])
const shownActivities = ref(10)
const measures = computed(() => [...Map.groupBy(data.value?.measurements ?? [], m => m.kind)].map(([kind, list]) => ({ kind, points: list.map(m => ({ at: new Date(`${m.measuredOn}T12:00`).getTime(), value: Number(m.value) })) })))

const { data: photos, error: photosError, execute: loadPhotos } = useFetch<{ id: string, pose: string, takenOn: string, url: string }[]>(`/api/v1/clients/${id}/photos`, { key: `photos-${id}`, immediate: false, default: () => [] })
watch(view, v => v === 'progressi' && loadPhotos(), { immediate: true })

/* Check */
const { data: templates, execute: loadTemplates } = useFetch<{ id: string, name: string }[]>('/api/v1/check-templates', { key: 'check-templates', immediate: false, default: () => [] })
const requesting = ref(false)
const request = reactive({ templateId: '', dueOn: isoDay(), repeat: '0' })
async function openRequest() {
  await loadTemplates()
  request.templateId = templates.value[0]?.id ?? ''
  requesting.value = true
}
async function sendRequest() {
  if (await attempt(() => $fetch(`/api/v1/clients/${id}/checks` as string, { method: 'POST', body: { templateId: request.templateId, dueOn: request.dueOn, everyDays: Number(request.repeat) || null } }))) {
    requesting.value = false
    await refresh()
  }
}

/* Dati e note: si salvano da soli. */
const note = ref('')
const goal = ref('')
const name = ref('')
// Solo al primo caricamento: un aggiornamento non deve cancellare ciò che si sta scrivendo.
const filled = ref(false)
watch(data, (d) => {
  if (!d || filled.value) return
  filled.value = true
  note.value = d.privateNote
  goal.value = d.goal
  name.value = d.name
}, { immediate: true })
const noteState = ref<'saved' | 'saving' | 'error'>('saved')
async function patch(body: Record<string, unknown>) {
  noteState.value = 'saving'
  const ok = await attempt(() => $fetch(`/api/v1/clients/${id}` as string, { method: 'PATCH', body }))
  noteState.value = ok ? 'saved' : 'error'
  if (ok) await refresh()
}
const saveNote = useDebounceFn(() => { if (note.value !== data.value?.privateNote) void patch({ privateNote: note.value }) }, 800)
const remove = () => attempt(async () => { await $fetch(`/api/v1/clients/${id}` as string, { method: 'DELETE' }); clearNuxtData('clients'); await navigateTo('/clienti') })
const menu = computed(() => [[
  { label: t('client.edit'), icon: 'i-lucide-pencil', onSelect: () => navigateTo({ query: { vista: 'note' } }) },
  { label: t(data.value?.archivedAt ? 'client.restore' : 'client.archive'), icon: 'i-lucide-archive', onSelect: () => patch({ archived: !data.value?.archivedAt }) },
], [{ label: t('client.delete'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { deleting.value = true } }]])
const pendingChecks = computed(() => data.value?.checks.filter(c => c.submittedAt && !c.repliedAt).length ?? 0)
</script>

<template>
  <div>
    <header class="tone-field text-white px-5 md:px-8 xl:px-12 pt-6 pb-14">
      <NuxtLink to="/clienti" class="inline-flex items-center gap-1.5 min-h-8 font-medium hover:underline underline-offset-4 focus-visible:outline-white"><UIcon name="i-lucide-arrow-left" class="size-4" />{{ t('nav.clients') }}</NuxtLink>
      <div class="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div class="min-w-0 max-w-2xl">
          <h1 class="text-3xl md:text-4xl font-bold tracking-tight">{{ data?.name ?? ' ' }}</h1>
          <p v-if="data?.goal" class="mt-1 text-lg text-pretty">{{ data.goal }}</p>
        </div>
        <div v-if="data" class="flex items-center gap-2">
          <UButton v-if="!data.joined && !data.archivedAt" class="bg-white text-(--tone-deep) hover:bg-white/90" color="neutral" icon="i-lucide-send" @click="inviting = true">{{ t('today.invite') }}</UButton>
          <UButton v-else-if="!data.archivedAt" class="bg-white text-(--tone-deep) hover:bg-white/90" color="neutral" icon="i-lucide-plus" @click="programming = true">{{ t('client.newProgram') }}</UButton>
          <UDropdownMenu :items="menu"><UButton icon="i-lucide-ellipsis" variant="ghost" class="text-white hover:bg-white/15 focus-visible:outline-white" :aria-label="t('client.more')" /></UDropdownMenu>
        </div>
      </div>
    </header>

    <div class="px-5 md:px-8 xl:px-12 pb-14 max-w-6xl">
      <PageState :pending="status === 'pending'" :error="error" :has-data="!!data" @retry="refresh()">
        <template v-if="data">
          <p v-if="data.archivedAt" class="mb-4 text-muted">{{ t('client.archivedText') }}</p>
          <nav ref="tabs" :aria-label="t('client.views')" class="-mx-5 px-5 overflow-x-auto border-b border-default mb-7">
            <ul class="flex gap-6 w-max">
              <li v-for="v in VIEWS" :key="v" class="relative">
                <NuxtLink :to="{ query: v === 'panoramica' ? {} : { vista: v } }" replace :aria-current="v === view ? 'page' : undefined" class="flex items-center gap-1.5 min-h-11 font-medium border-b-2 -outline-offset-2" :class="v === view ? 'border-primary text-highlighted' : 'border-transparent text-muted hover:text-highlighted'">
                  {{ t(`client.view.${v}`) }}
                  <span v-if="v === 'check' && pendingChecks" class="num tone-button text-white text-xs font-semibold rounded-full min-w-5 h-5 px-1.5 grid place-items-center">{{ pendingChecks }}<span class="sr-only"> {{ t('today.checks') }}</span></span>
                </NuxtLink>
              </li>
            </ul>
          </nav>

          <ClientOverview v-if="view === 'panoramica'" :data="data" :lifts="lifts" @program="programming = true" />

          <div v-else-if="view === 'schede'">
            <EmptyState v-if="!data.programs.length" :title="t('client.noProgram')" :text="t('client.noProgramText')"><UButton icon="i-lucide-plus" @click="programming = true">{{ t('client.newProgram') }}</UButton></EmptyState>
            <NuxtLink v-for="p in data.programs" :key="p.id" :to="`/schede/${p.id}`" class="flex flex-wrap items-center gap-x-4 border-b border-default py-3 hover:bg-muted transition-colors duration-100">
              <span class="font-semibold text-highlighted flex-1 min-w-48">{{ p.name }}</span>
              <span class="text-sm text-muted">{{ t(p.publishedRev === null ? 'program.draft' : p.publishedRev === p.draftRev ? 'program.published' : 'program.changed') }}</span>
              <span class="text-sm text-muted">{{ t('templates.updated', { when: relative(p.updatedAt) }) }}</span>
            </NuxtLink>
          </div>

          <div v-else-if="view === 'storico'">
            <EmptyState v-if="!data.sessions.length" :title="t('client.noHistory')" :text="t('client.noHistoryText')" />
            <article v-for="s in data.sessions" :key="s.id" class="border-b border-default">
              <h2>
                <button type="button" class="w-full flex items-center gap-4 py-3 text-left hover:bg-muted transition-colors duration-100" :aria-expanded="openSession === s.id" @click="openSession = openSession === s.id ? undefined : s.id">
                  <UIcon name="i-lucide-chevron-right" class="size-4 text-muted transition-transform duration-150" :class="{ 'rotate-90': openSession === s.id }" />
                  <span class="flex-1 min-w-0"><span class="block font-semibold text-highlighted">{{ s.snapshot.day.name }}</span><span class="block text-sm font-normal text-muted first-letter:uppercase">{{ longDate(s.startedAt) }}<template v-if="minutes(s)">, {{ t('client.minutes', { n: minutes(s) }) }}</template><template v-if="s.status === 'active'">, {{ t('session.active').toLowerCase() }}</template></span></span>
                  <WorkoutStack :day="s.snapshot.day" :done="doneOf(s)" small class="hidden sm:block w-28 text-(--ui-primary)" />
                </button>
              </h2>
              <dl v-if="openSession === s.id" class="pb-5 pl-8 space-y-3">
                <div v-for="slot in daySlots(s.snapshot.day)" :key="slot.id" class="grid sm:grid-cols-[minmax(0,18rem)_1fr] gap-x-6">
                  <dt class="text-toned">{{ exerciseIn(s, slot.id, slot.exerciseId)?.name }}<span v-if="s.slots[slot.id]?.substituteId" class="block text-sm text-muted">{{ t('client.insteadOf', { name: s.snapshot.exercises.find(e => e.id === slot.exerciseId)?.name }) }}</span></dt>
                  <dd>
                    <span class="num flex flex-wrap gap-x-5 font-medium text-highlighted"><span v-for="x in setsOf(s, slot.id)" :key="x.id">{{ setText(x) }}</span><span v-if="!setsOf(s, slot.id).length" class="text-muted font-normal">{{ t('client.skipped') }}</span></span>
                    <span v-if="s.slots[slot.id]?.note" class="block text-sm text-muted">{{ s.slots[slot.id]!.note }}</span>
                  </dd>
                </div>
              </dl>
            </article>
          </div>

          <div v-else-if="view === 'progressi'" class="space-y-12">
            <EmptyState v-if="!lift && !measures.length && !photos.length && !data.activities.length" :title="t('client.noProgress')" :text="t('client.noProgressText')" />
            <section v-if="lift" class="grid gap-8 lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)]">
              <div>
                <h2 class="text-lg font-semibold text-highlighted mb-2">{{ t('client.records') }}</h2>
                <ul class="max-h-80 overflow-y-auto -mx-2">
                  <li v-for="l in lifts" :key="l.id">
                    <button type="button" :aria-pressed="l.id === lift.id" class="w-full text-left rounded-lg px-2 py-1.5" :class="l.id === lift.id ? 'bg-(--selected) text-(--selected-text)' : 'hover:bg-muted'" @click="chosen = l.id">
                      <span class="block font-medium">{{ l.name }}</span><span class="num block text-sm opacity-90">{{ setText(l.best) }}, {{ relative(l.bestAt) }}</span>
                    </button>
                  </li>
                </ul>
              </div>
              <LineChart :key="lift.id" :date="date" :decimal="decimal" :points="lift.points" :label="t('client.bestSet', { name: lift.name })" unit="kg" />
            </section>
            <section v-if="measures.length">
              <h2 class="text-lg font-semibold text-highlighted mb-4">{{ t('client.measures') }}</h2>
              <div class="grid gap-10 lg:grid-cols-2"><LineChart v-for="m in measures" :key="m.kind" :date="date" :decimal="decimal" :points="m.points" :label="t(`measure.${m.kind}`)" :unit="m.kind === 'weight' ? 'kg' : 'cm'" /></div>
            </section>
            <section v-if="data.activities.length" class="max-w-3xl">
              <h2 class="text-lg font-semibold text-highlighted">{{ t('client.activities') }}</h2>
              <p class="mb-2 text-sm text-muted">{{ t('client.activitiesText') }}</p>
              <ul><li v-for="a in data.activities.slice(0, shownActivities)" :key="a.externalId" class="num flex flex-wrap items-baseline gap-x-4 border-b border-default py-2.5"><span class="flex-1 min-w-32 font-medium text-highlighted">{{ t(`activity.${a.kind}`) }}</span><span>{{ t('client.minutes', { n: Math.max(1, Math.round((a.endedAt - a.startedAt) / 60_000)) }) }}</span><span class="w-28 text-right text-muted">{{ date(a.startedAt) }}</span><span class="w-full truncate text-sm text-muted sm:w-32 sm:text-right">{{ sourceName(a.source) }}</span></li></ul>
              <UButton v-if="data.activities.length > shownActivities" class="mt-2 -ml-2" variant="ghost" color="neutral" @click="shownActivities += 40">{{ t('client.moreActivities') }}</UButton>
            </section>
            <section v-if="photos.length || photosError">
              <h2 class="text-lg font-semibold text-highlighted mb-3">{{ t('client.photos') }}</h2>
              <p v-if="photosError" role="alert" class="text-error">{{ t('client.photosError') }}</p>
              <ul class="flex gap-3 overflow-x-auto pb-2">
                <li v-for="p in photos" :key="p.id" class="shrink-0"><img :src="p.url" :alt="t('client.photoAlt', { pose: t(`pose.${p.pose}`), date: date(p.takenOn) })" class="h-72 rounded-xl object-cover" loading="lazy"><p class="mt-1 text-sm text-muted">{{ t(`pose.${p.pose}`) }}, {{ date(p.takenOn) }}</p></li>
              </ul>
            </section>
          </div>

          <ClientNutrition v-else-if="view === 'calorie'" :key="data.nutrition[0]?.since" :data="data" @saved="refresh()" />

          <ClientChecks v-else-if="view === 'check'" :data="data" @request="openRequest" @changed="refresh()" />

          <div v-else class="max-w-2xl space-y-6">
            <div class="grid sm:grid-cols-2 gap-4">
              <UFormField :label="t('clients.name')"><UInput v-model="name" class="w-full" maxlength="80" @change="name.trim() && patch({ name })" /></UFormField>
              <UFormField :label="t('clients.goal')"><UInput v-model="goal" class="w-full" maxlength="500" @change="patch({ goal })" /></UFormField>
            </div>
            <UFormField :label="t('client.privateNote')" :help="t('client.privateHelp')"><UTextarea v-model="note" autoresize :rows="8" class="w-full" maxlength="10000" @update:model-value="noteState = 'saving'; saveNote()" /></UFormField>
            <SaveStatus :state="noteState" :label="t(`save.${noteState}`)" />
          </div>
        </template>
      </PageState>
    </div>

    <template v-if="data">
      <InviteDialog v-model:open="inviting" :client-id="id" :name="data.name" />
      <NewProgramDialog v-model:open="programming" :client="data" :previous="data.programs" />
      <ConfirmDialog v-model:open="deleting" :title="t('client.deleteTitle', { name: data.name })" :text="t('client.deleteText')" :action="t('client.deleteAction')" @confirm="remove" />
      <UModal v-model:open="requesting" :title="t('client.requestCheck')" :description="t('client.requestText')">
        <template #body>
          <form v-if="templates.length" id="request-check" class="space-y-4" @submit.prevent="sendRequest">
            <UFormField :label="t('checks.template')"><USelect v-model="request.templateId" :items="templates.map(x => ({ value: x.id, label: x.name }))" class="w-full" /></UFormField>
            <div class="grid grid-cols-2 gap-4">
              <UFormField :label="t('checks.when')"><UInput v-model="request.dueOn" type="date" required class="w-full" /></UFormField>
              <UFormField :label="t('checks.repeat')"><USelect v-model="request.repeat" :items="['0', '7', '14', '28'].map(v => ({ value: v, label: t(`checks.every.${v}`) }))" class="w-full" /></UFormField>
            </div>
          </form>
          <EmptyState v-else class="!py-0" :title="t('checks.emptyTitle')"><UButton to="/check">{{ t('checks.add') }}</UButton></EmptyState>
        </template>
        <template v-if="templates.length" #footer><UButton variant="ghost" color="neutral" @click="requesting = false">{{ t('action.cancel') }}</UButton><UButton type="submit" form="request-check">{{ t('client.sendCheck') }}</UButton></template>
      </UModal>
    </template>
  </div>
</template>
