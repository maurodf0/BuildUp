<script setup lang="ts">
import { addDays, bestEstimate, bestSet, setsPerMuscle, slugify, sourceName, weekRecap } from '@buildup/shared'
import { useDebounceFn } from '@vueuse/core'

const VIEWS = ['panoramica', 'aderenza', 'partenza', 'schede', 'storico', 'progressi', 'abitudini', 'calorie', 'check', 'note'] as const
type View = typeof VIEWS[number]

const { t } = useI18n()
const route = useRoute()
const id = String(route.params.id)
const { attempt } = useErrors()
const { relative, date, set: setText, decimal } = useWhen()
const { data, error, status, refresh } = useFetch<ClientDetail>(`/api/v1/clients/${id}`, { key: `client-${id}` })
useRootTone(() => toneOf(id))
const view = computed<View>(() => VIEWS.find(v => v === route.query.vista) ?? 'panoramica')
/** Sul telefono le sezioni scorrono: quella aperta deve restare in vista. */
const tabs = useTemplateRef<HTMLElement>('tabs')
watch([view, tabs], () => tabs.value?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }), { flush: 'post' })
const { me } = useMe()
/** Con dei collaboratori il titolare sceglie chi segue il cliente. */
const isOwner = computed(() => me.value?.coach?.role === 'owner')
const { data: team, execute: loadTeam } = useFetch<{ members: Teammate[] }>('/api/v1/team', { key: 'team', immediate: false })
watch(view, v => v === 'note' && isOwner.value && me.value!.coach!.colleagues > 0 && loadTeam(), { immediate: true })
const inviting = ref(route.query.invita === '1')
const programming = ref(false)
const deleting = ref(false)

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
/** Massimale stimato: utile per confrontare serie con ripetizioni diverse. */
const estimates = computed(() => {
  const found = new Map<string, { at: number, value: number }[]>()
  for (const s of [...data.value?.sessions ?? []].reverse()) {
    for (const [exerciseId, sets] of Map.groupBy(s.sets, x => x.exerciseId)) {
      const value = bestEstimate(sets)
      if (value !== undefined) found.set(exerciseId, [...found.get(exerciseId) ?? [], { at: s.startedAt, value }])
    }
  }
  return found
})
const reading = ref<'best' | 'max'>('best')
const { byId: library } = useExercises()
const muscles = computed(() => setsPerMuscle(data.value?.sessions ?? [], x => library.value.get(x)?.muscle, 8))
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
const writing = ref(false)
/** Riepilogo pronto da inviare: l'ultima settimana con almeno un allenamento, questa o la scorsa. */
const weekText = computed(() => {
  const list = data.value?.sessions ?? []
  const now = weekRecap(list, Date.now())
  const recap = now.now.workouts ? now : weekRecap(list, addDays(now.from, -7))
  const { workouts, sets } = recap.now
  if (!workouts) return ''
  const better = recap.better.slice(0, 3).map(b => t('message.week.lift', { name: b.name, from: decimal(b.from), to: decimal(b.to) })).join('; ')
  return t('message.week.text', {
    when: t(recap === now ? 'message.week.this' : 'message.week.last'), workouts: t('message.week.workouts', { n: workouts }, workouts), sets: t('message.week.sets', { n: sets }, sets),
    better: better && t('message.week.better', { list: better }),
  })
})
const tag = ref('')
function addTag() {
  const value = tag.value.trim().toLowerCase()
  tag.value = ''
  if (value && !data.value!.tags.includes(value)) void patch({ tags: [...data.value!.tags, value] })
}
const menu = computed(() => [[
  { label: t('growth.write'), icon: 'i-lucide-message-circle', onSelect: () => { writing.value = true } },
  { label: t('report.menu'), icon: 'i-lucide-file-down', children: [28, 84, 182].map(n => ({ label: t(`report.days.${n}`), onSelect: () => report(n) })) },
  { label: t('client.edit'), icon: 'i-lucide-pencil', onSelect: () => navigateTo({ query: { vista: 'note' } }) },
  { label: t(data.value?.archivedAt ? 'client.restore' : 'client.archive'), icon: 'i-lucide-archive', onSelect: () => patch({ archived: !data.value?.archivedAt }) },
], ...isOwner.value ? [[{ label: t('client.delete'), icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => { deleting.value = true } }]] : []])
const openPains = computed(() => data.value?.pains.filter(p => !p.handled).length ?? 0)
const pendingChecks = computed(() => data.value?.checks.filter(c => c.submittedAt && !c.repliedAt).length ?? 0)
const report = (days: number) => attempt(() => downloadPdf(`/api/v1/clients/${id}/report?days=${days}`, `progressi-${slugify(data.value!.name)}`))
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
                  <span v-if="v === 'partenza' && openPains" class="num tone-button text-white text-xs font-semibold rounded-full min-w-5 h-5 px-1.5 grid place-items-center">{{ openPains }}<span class="sr-only"> {{ t('start.openPains') }}</span></span>
                  <span v-if="v === 'check' && pendingChecks" class="num tone-button text-white text-xs font-semibold rounded-full min-w-5 h-5 px-1.5 grid place-items-center">{{ pendingChecks }}<span class="sr-only"> {{ t('today.checks') }}</span></span>
                </NuxtLink>
              </li>
            </ul>
          </nav>

          <div v-if="view === 'panoramica'" class="space-y-10">
            <ClientIncreases v-if="data.increases.length && !data.archivedAt" :client-id="id" :increases="data.increases" @changed="refresh()" />
            <ClientStalls v-if="data.stalls.length && !data.archivedAt" :client-id="id" :stalls="data.stalls" @changed="refresh()" />
            <ClientTests v-if="data.tests.length && !data.archivedAt" :client-id="id" :client-name="data.name" :tests="data.tests" @changed="refresh()" />
            <ClientOverview :data="data" :lifts="lifts" @program="programming = true" />
          </div>

          <ClientAdherence v-else-if="view === 'aderenza'" :data="data" @save="patch" />

          <ClientStart v-else-if="view === 'partenza'" :data="data" @save="patch" @changed="refresh()" />

          <div v-else-if="view === 'schede'" class="space-y-10">
            <ClientPath :data="data" @changed="refresh()" />
            <ClientPhases :key="JSON.stringify(data.phases)" :plan="data.phases" @save="phases => patch({ phases })" />
            <div>
              <h2 class="text-lg font-semibold text-highlighted mb-1">{{ t('client.programs') }}</h2>
              <EmptyState v-if="!data.programs.length" :title="t('client.noProgram')" :text="t('client.noProgramText')"><UButton icon="i-lucide-plus" @click="programming = true">{{ t('client.newProgram') }}</UButton></EmptyState>
              <NuxtLink v-for="p in data.programs" :key="p.id" :to="`/schede/${p.id}`" class="flex flex-wrap items-center gap-x-4 border-b border-default py-3 hover:bg-muted transition-colors duration-100">
                <span class="font-semibold text-highlighted flex-1 min-w-48">{{ p.name }}</span>
                <span class="text-sm text-muted">{{ t(p.publishedRev === null ? 'program.draft' : p.publishedRev === p.draftRev ? 'program.published' : 'program.changed') }}</span>
                <span class="text-sm text-muted">{{ t('templates.updated', { when: relative(p.updatedAt) }) }}</span>
              </NuxtLink>
            </div>
          </div>

          <ClientHistory v-else-if="view === 'storico'" :data="data" />

          <div v-else-if="view === 'progressi'" class="space-y-12">
            <ClientGoals :data="data" @changed="refresh()" />
            <EmptyState v-if="!lift && !measures.length && !photos.length && !data.activities.length && !data.folds.length" :title="t('client.noProgress')" :text="t('client.noProgressText')" />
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
              <div>
                <div role="group" :aria-label="t('client.reading')" class="mb-4 inline-flex gap-1 p-1 rounded-full bg-muted">
                  <button v-for="r in (['best', 'max'] as const)" :key="r" type="button" :aria-pressed="reading === r" class="min-h-9 px-4 rounded-full font-medium" :class="reading === r ? 'tone-button text-white' : 'text-toned hover:text-highlighted'" @click="reading = r">{{ t(`client.readings.${r}`) }}</button>
                </div>
                <LineChart v-if="reading === 'best'" :key="lift.id" :date="date" :decimal="decimal" :points="lift.points" :label="t('client.bestSet', { name: lift.name })" unit="kg" />
                <template v-else>
                  <LineChart v-if="estimates.get(lift.id)" :key="`max-${lift.id}`" :date="date" :decimal="decimal" :points="estimates.get(lift.id)!" :label="t('client.estimated', { name: lift.name })" unit="kg" />
                  <p v-else class="py-6 text-toned">{{ t('client.noEstimate') }}</p>
                  <p class="mt-2 text-sm text-muted max-w-prose">{{ t('client.estimateText') }}</p>
                </template>
              </div>
            </section>
            <ClientLoad :sessions="data.sessions" />
            <ClientMaxes :data="data" @changed="refresh()" />
            <section v-if="muscles.length" class="max-w-2xl">
              <h2 class="text-lg font-semibold text-highlighted">{{ t('client.muscles') }}</h2>
              <p class="mb-3 text-toned">{{ t('client.musclesText') }}</p>
              <MuscleWeeks :rows="muscles" :label="t('client.muscles')" :this-week="t('client.thisWeek')" :average="t('client.weekAverage')" />
            </section>
            <section v-if="measures.length">
              <h2 class="text-lg font-semibold text-highlighted mb-4">{{ t('client.measures') }}</h2>
              <div class="grid gap-10 lg:grid-cols-2"><LineChart v-for="m in measures" :key="m.kind" :date="date" :decimal="decimal" :points="m.points" :odd="m.kind === 'weight' ? values => t('measure.odd', { values }) : undefined" :label="t(`measure.${m.kind}`)" :unit="m.kind === 'weight' ? 'kg' : 'cm'" /></div>
            </section>
            <ClientFolds :data="data" @changed="refresh()" />
            <section v-if="data.activities.length" class="max-w-3xl">
              <h2 class="text-lg font-semibold text-highlighted">{{ t('client.activities') }}</h2>
              <p class="mb-2 text-sm text-muted">{{ t('client.activitiesText') }}</p>
              <ul><li v-for="a in data.activities.slice(0, shownActivities)" :key="a.externalId" class="num flex flex-wrap items-baseline gap-x-4 border-b border-default py-2.5"><span class="flex-1 min-w-32 font-medium text-highlighted">{{ t(`activity.${a.kind}`) }}</span><span>{{ t('client.minutes', { n: Math.max(1, Math.round((a.endedAt - a.startedAt) / 60_000)) }) }}</span><span class="w-28 text-right text-muted">{{ date(a.startedAt) }}</span><span class="w-full truncate text-sm text-muted sm:w-32 sm:text-right">{{ sourceName(a.source) }}</span></li></ul>
              <UButton v-if="data.activities.length > shownActivities" class="mt-2 -ml-2" variant="ghost" color="neutral" @click="shownActivities += 40">{{ t('client.moreActivities') }}</UButton>
            </section>
            <section v-if="photos.length || photosError">
              <h2 class="text-lg font-semibold text-highlighted mb-3">{{ t('client.photos') }}</h2>
              <p v-if="photosError" role="alert" class="text-error">{{ t('client.photosError') }}</p>
              <PhotoCompare class="max-w-2xl mb-8" :photos="photos" :date="d => date(`${d}T12:00`)" :pose="p => t(`pose.${p}`)" :labels="{ before: t('client.photoBefore'), after: t('client.photoAfter'), title: t('client.photoCompare') }" />
              <ul class="flex gap-3 overflow-x-auto pb-2">
                <li v-for="p in photos" :key="p.id" class="shrink-0"><img :src="p.url" :alt="t('client.photoAlt', { pose: t(`pose.${p.pose}`), date: date(p.takenOn) })" class="h-72 rounded-xl object-cover" loading="lazy"><p class="mt-1 text-sm text-muted">{{ t(`pose.${p.pose}`) }}, {{ date(p.takenOn) }}</p></li>
              </ul>
            </section>
          </div>

          <ClientHabits v-else-if="view === 'abitudini'" :key="JSON.stringify(data.habits)" :data="data" @changed="refresh()" />

          <ClientNutrition v-else-if="view === 'calorie'" :key="data.nutrition[0]?.since" :data="data" @saved="refresh()" />

          <div v-else-if="view === 'check'"><ClientVideos :client-id="id" /><ClientChecks :data="data" @request="openRequest" @changed="refresh()" /></div>

          <div v-else class="max-w-3xl space-y-12">
            <ClientPackages :data="data" @changed="refresh()" />
            <ClientReview :data="data" @changed="refresh()" />
            <div class="max-w-2xl space-y-6">
              <div class="grid sm:grid-cols-2 gap-4">
                <UFormField :label="t('clients.name')"><UInput v-model="name" class="w-full" maxlength="80" @change="name.trim() && patch({ name })" /></UFormField>
                <UFormField :label="t('clients.goal')"><UInput v-model="goal" class="w-full" maxlength="500" @change="patch({ goal })" /></UFormField>
              </div>
              <div class="grid sm:grid-cols-2 gap-4">
                <UFormField :label="t('growth.field.phone')" :help="t('client.phoneHelp')"><UInput :model-value="data.phone" type="tel" maxlength="30" class="w-full" @change="patch({ phone: ($event.target as HTMLInputElement).value })" /></UFormField>
                <UFormField :label="t('client.renewsOn')" :help="t('client.renewsHelp')"><UInput :model-value="data.renewsOn ?? ''" type="date" class="w-full" @change="patch({ renewsOn: ($event.target as HTMLInputElement).value || null })" /></UFormField>
              </div>
              <UFormField :label="t('client.tags')" :help="t('client.tagsHelp')">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span v-for="x in data.tags" :key="x" class="inline-flex items-center rounded-full bg-(--selected) text-(--selected-text) pl-3 text-sm font-medium">{{ x }}<button type="button" class="size-8 grid place-items-center rounded-full" :aria-label="t('client.removeTag', { tag: x })" @click="patch({ tags: data!.tags.filter(y => y !== x) })"><UIcon name="i-lucide-x" class="size-3.5" /></button></span>
                  <UInput v-if="data.tags.length < 10" v-model="tag" maxlength="30" class="w-44" :placeholder="t('client.addTag')" @keydown.enter.prevent="addTag" @blur="addTag" />
                </div>
              </UFormField>
              <UFormField v-if="team && team.members.length > 1" :label="t('team.followedBy')" :help="t('team.giveHelp')"><USelect :model-value="data.coachId" :items="team.members.map(m => ({ label: m.name, value: m.id }))" class="w-full max-w-sm" @update:model-value="v => patch({ coachId: v })" /></UFormField>
              <USwitch :model-value="data.freeWorkouts" :label="t('client.freeWorkouts')" :description="t('client.freeWorkoutsHelp')" @update:model-value="v => patch({ freeWorkouts: v })" />
              <UFormField :label="t('client.privateNote')" :help="t('client.privateHelp')"><UTextarea v-model="note" autoresize :rows="8" class="w-full" maxlength="10000" @update:model-value="noteState = 'saving'; saveNote()" /></UFormField>
              <SaveStatus :state="noteState" :label="t(`save.${noteState}`)" />
            </div>
          </div>
        </template>
      </PageState>
    </div>

    <template v-if="data">
      <MessageDialog v-model:open="writing" :name="data.name" :phone="data.phone" :kinds="[...weekText ? ['week'] : [], 'idle', 'well', 'check', 'renew']" :texts="weekText ? { week: weekText } : undefined" />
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
