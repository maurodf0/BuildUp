<script setup lang="ts">
import { bestEstimate, comparableFolds, foldSum, rhythm, setsPerMuscle, measurementKindSchema, newId, parseDecimal, stepDecimal } from '@buildup/shared'
import type { Exercise, MeasurementKind } from '@buildup/shared'
import type { Lift } from '~/db/repository'

const { t } = useI18n()
const { $database } = useNuxtApp()
const account = useAccountStore()
const sync = useSyncStore()
const problem = useProblem()
const format = useFormat()
const TABS = ['lifts', 'measures', 'activity', 'photos'] as const
const tab = ref<typeof TABS[number]>(useRoute().query.sezione === 'attivita' ? 'activity' : 'lifts')
const tabs = computed(() => account.mode === 'account' ? TABS.filter(x => x === 'photos' ? account.extras?.photosAvailable : x !== 'activity' || hasHealth() || account.extras?.activities?.length) : ['lifts' as const])

/* Carichi */
const lifts = shallowRef<Lift[]>([])
const times = shallowRef<number[]>([])
const month = computed(() => times.value.filter(at => at >= Date.now() - 30 * 86_400_000).length)
const weeks = computed(() => rhythm(times.value, 5))
type Done = Awaited<ReturnType<Awaited<ReturnType<typeof $database>>['doneSets']>>
const sessions = shallowRef<Done>([])
const reading = ref<'best' | 'max'>('best')
const picked = ref<string>()
const estimable = computed(() => new Set(sessions.value.flatMap(s => s.sets.map(x => x.exerciseId).filter((id, i, all) => all.indexOf(id) === i && bestEstimate(s.sets.filter(x => x.exerciseId === id)) !== undefined))))
// Senza una scelta si apre un esercizio che ha davvero qualcosa da mostrare.
const lift = computed(() => lifts.value.find(l => l.exerciseId === picked.value) ?? (reading.value === 'max' ? lifts.value.find(l => estimable.value.has(l.exerciseId)) : undefined) ?? lifts.value[0])
const everyRecord = ref(false)
const FEW = 6
const chosen = computed({ get: () => lift.value?.exerciseId, set: (v) => { picked.value = v } })
const sinceFirst = (list: { at: number, value: number }[], unit: string) => {
  const change = Math.round((list.at(-1)!.value - list[0]!.value) * 100) / 100
  if (list.length < 2) return t('progress.first')
  return change ? t('progress.since', { change: `${format.signed(change)} ${unit}`, date: format.shortDay(list[0]!.at) }) : t('progress.sinceSame', { date: format.shortDay(list[0]!.at) })
}
const records = computed(() => lifts.value.map(l => ({ id: l.exerciseId, label: l.name, value: `${format.decimal(l.best.weightKg!)} × ${l.best.amount}`, detail: sinceFirst(l.points, 'kg'), values: l.points.map(p => p.value) })))
/** Muscoli degli esercizi scritti da chi si allena: il server non li conosce. */
const own = shallowRef(new Map<string, string>())
const known = shallowRef<Exercise[]>([])
const muscles = computed(() => setsPerMuscle(sessions.value, id => own.value.get(id) ?? account.extras?.muscles?.[id], 6))
const estimate = computed(() => sessions.value.flatMap((s) => {
  const value = bestEstimate(s.sets.filter(x => x.exerciseId === lift.value?.exerciseId))
  return value === undefined ? [] : [{ at: s.startedAt, value }]
}))
async function load() {
  const db = await $database()
  sessions.value = await db.doneSets()
  known.value = await db.knownExercises()
  own.value = new Map(known.value.flatMap(e => e.muscle ? [[e.id, e.muscle]] : []))
  // Per primo chi è cresciuto di più: è la prima cosa che si vuole vedere.
  const growth = (l: Lift) => l.points.length > 1 && l.points[0]!.value > 0 ? l.points.at(-1)!.value / l.points[0]!.value : 0
  lifts.value = (await db.lifts()).toSorted((a, b) => growth(b) - growth(a))
  times.value = await db.completedAt(Date.now() - 40 * 86_400_000)
}
watch(() => sync.syncedAt, load, { immediate: true })

/* Misure */
const KINDS = measurementKindSchema.options
const kind = ref<MeasurementKind>('weight')
const unit = computed(() => kind.value === 'weight' ? 'kg' : 'cm')
const points = computed(() => (account.extras?.measurements ?? []).filter(m => m.kind === kind.value).map(m => ({ at: new Date(`${m.measuredOn}T12:00`).getTime(), value: Number(m.value) })))
const folds = computed(() => comparableFolds(account.extras?.folds ?? []).map(f => ({ at: new Date(`${f.measuredOn}T12:00`).getTime(), value: foldSum(f.values) })))
const adding = ref(false)
const value = ref('')
const error = ref('')
const busy = ref(false)
function open() {
  const last = points.value.at(-1)
  value.value = last ? format.decimal(String(last.value)) : ''
  error.value = ''
  adding.value = true
}
const step = (direction: 1 | -1) => {
  const now = parseDecimal(value.value)
  value.value = format.decimal(stepDecimal(now.ok ? now.value : '0', kind.value === 'weight' ? '0.1' : '0.5', direction))
}
async function save() {
  const parsed = parseDecimal(value.value)
  if (!parsed.ok || Number(parsed.value) <= 0) {
    error.value = t('error.format')
    return
  }
  busy.value = true
  error.value = ''
  try {
    await account.api.call('PUT', '/api/v1/client/measurements', { id: newId(), kind: kind.value, value: parsed.value, measuredOn: isoDay() })
    await sync.run(true)
    adding.value = false
  }
  catch (e) { error.value = problem(e) }
  finally { busy.value = false }
}

/* Foto */
interface Photo { id: string, pose: 'front' | 'side' | 'back', takenOn: string, url: string }
const photos = shallowRef<Photo[]>()
const photosError = ref('')
const shown = ref<Photo>()
async function loadPhotos() {
  photosError.value = ''
  try { photos.value = await account.api.call<Photo[]>('GET', '/api/v1/client/photos') }
  catch (e) { photosError.value = problem(e) }
}
watch(tab, v => v === 'photos' && loadPhotos())
const byDay = computed(() => [...Map.groupBy(photos.value ?? [], p => p.takenOn)])
async function removePhoto() {
  const id = shown.value!.id
  shown.value = undefined
  try { await account.api.call('DELETE', `/api/v1/client/photos/${id}`) }
  catch (e) { photosError.value = problem(e) }
  await loadPhotos()
}
const day = (iso: string) => format.shortDay(new Date(`${iso}T12:00`).getTime())
useTone(() => undefined)
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('nav.progress')" :done="{}">
      <p class="num">{{ t('progress.month', { n: month }, month) }}</p>
      <div class="mt-5 space-y-1.5" aria-hidden="true">
        <div class="grid grid-cols-7 gap-1.5 text-center text-xs font-medium uppercase"><span v-for="d in weeks[0]" :key="d.at">{{ format.weekday(d.at) }}</span></div>
        <div v-for="week in weeks" :key="week[0]!.at" class="grid grid-cols-7 gap-1.5"><span v-for="d in week" :key="d.at" class="h-5 rounded-md" :class="[d.count ? 'bg-white' : d.state === 'future' ? 'bg-white/10' : 'bg-white/25', { 'ring-2 ring-white': d.state === 'today' }]" /></div>
      </div>
    </PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-7">
      <div v-if="tabs.length > 1" role="group" :aria-label="t('nav.progress')" class="flex p-1 mb-6 rounded-full bg-muted">
        <button v-for="x in tabs" :key="x" type="button" :aria-pressed="tab === x" class="flex-1 min-w-0 h-12 rounded-full text-[0.9375rem] font-semibold transition-colors duration-150" :class="tab === x ? 'tone-button text-white' : 'text-toned'" @click="tab = x">{{ t(`progress.${x}`) }}</button>
      </div>

      <template v-if="tab === 'lifts'">
        <GoalList v-if="account.mode === 'account'" class="mb-10" />
        <template v-if="lift">
          <div role="group" :aria-label="t('progress.reading')" class="mb-4 flex gap-2">
            <button v-for="r in (['best', 'max'] as const)" :key="r" type="button" :aria-pressed="reading === r" class="h-12 px-4 rounded-full font-medium" :class="reading === r ? 'bg-(--selected) text-(--selected-text)' : 'text-toned'" @click="reading = r">{{ t(`progress.readings.${r}`) }}</button>
          </div>
          <LineChart v-if="reading === 'best'" :key="lift.exerciseId" :points="lift.points" :label="lift.name" unit="kg" :date="format.shortDay" :decimal="format.decimal" />
          <template v-else>
            <LineChart v-if="estimate.length" :key="`max-${lift.exerciseId}`" :points="estimate" :label="lift.name" unit="kg" :date="format.shortDay" :decimal="format.decimal" />
            <p v-else class="py-6 text-toned">{{ t('progress.noEstimate') }}</p>
            <p class="mt-2 text-sm text-muted text-pretty">{{ t('progress.estimateText') }}</p>
          </template>
          <h2 class="mt-8 mb-1 text-xl font-semibold text-highlighted">{{ t('progress.records') }}</h2>
          <TrendPicker v-model="chosen" :items="everyRecord ? records : records.slice(0, FEW)" />
          <UButton v-if="records.length > FEW && !everyRecord" class="mt-2" size="xl" block variant="soft" :label="t('progress.allRecords', { n: records.length })" @click="everyRecord = true" />
          <LoadWeeks class="mt-10" :sessions="sessions" :exercises="known" />
          <section v-if="account.extras?.maxes?.length" class="mt-10">
            <h2 class="text-xl font-semibold text-highlighted">{{ t('max.title') }}</h2>
            <p class="mb-2 text-toned text-pretty">{{ t('max.text') }}</p>
            <ul><li v-for="m in account.extras.maxes" :key="m.exerciseId" class="flex items-center justify-between gap-4 min-h-14 py-2 border-b border-default"><span class="text-lg font-medium text-highlighted">{{ m.name }}</span><span class="num text-right"><strong class="block text-lg text-highlighted">{{ t('sets.kg', { n: format.decimal(m.weightKg) }) }}</strong><span v-if="m.previous" class="block text-sm text-toned">{{ t('max.before', { kg: format.decimal(m.previous) }) }}</span></span></li></ul>
          </section>
          <template v-if="muscles.length">
            <h2 class="mt-10 mb-2 text-xl font-semibold text-highlighted">{{ t('progress.muscles') }}</h2>
            <MuscleWeeks :rows="muscles" :label="t('progress.muscles')" :this-week="t('progress.week')" :average="t('progress.average')" />
          </template>
        </template>
        <div v-else class="py-4"><h2 class="text-xl font-semibold text-highlighted">{{ t('progress.none') }}</h2><p class="mt-1 text-toned">{{ t('progress.noneText') }}</p></div>
      </template>

      <NuxtLink v-if="tab === 'lifts' && !account.solo && account.extras?.photosAvailable" to="/tecnica" class="mt-8 flex items-center gap-4 min-h-18 px-4 rounded-3xl bg-muted active:brightness-95"><UIcon name="i-lucide-video" class="size-6 shrink-0 text-(--selected-text)" /><span class="flex-1"><span class="block text-lg font-semibold text-highlighted">{{ t('technique.title') }}</span><span class="block text-sm text-toned">{{ t('technique.link') }}</span></span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" /></NuxtLink>

      <ConsentGate v-if="tab === 'measures'" kind="health">
        <div class="-mx-5 px-5 mb-5 flex gap-2 overflow-x-auto" role="group" :aria-label="t('progress.measures')">
          <button v-for="k in KINDS" :key="k" type="button" :aria-pressed="kind === k" class="h-12 px-4 shrink-0 rounded-full font-medium" :class="kind === k ? 'bg-(--selected) text-(--selected-text)' : 'text-toned'" @click="kind = k">{{ t(`measure.${k}`) }}</button>
        </div>
        <LineChart v-if="points.length" :key="kind" :odd="kind === 'weight' ? values => t('measure.odd', { values }) : undefined" :points="points" :label="t(`measure.${kind}`)" :unit="unit" :date="format.shortDay" :decimal="format.decimal" />
        <p v-else class="py-6 text-toned">{{ t('progress.noMeasure') }}</p>
        <p v-if="points.length > 1" class="num mt-2 text-lg font-semibold text-highlighted">{{ sinceFirst(points, unit) }}</p>
        <UButton class="mt-6" size="xl" block icon="i-lucide-plus" :label="t('progress.add')" @click="open" />
        <section v-if="folds.length" class="mt-10"><h2 class="text-xl font-semibold text-highlighted">{{ t('progress.folds') }}</h2><p class="mb-3 text-toned">{{ t('progress.foldsText') }}</p><LineChart :points="folds" :label="t('progress.folds')" unit="mm" :date="format.shortDay" :decimal="format.decimal" /></section>
      </ConsentGate>

      <ConsentGate v-else-if="tab === 'activity'" kind="import" current><ActivityPanel /></ConsentGate>

      <ConsentGate v-else-if="tab === 'photos'" kind="photos" @granted="loadPhotos">
        <PhotoAdd @added="loadPhotos" />
        <p v-if="photosError" role="alert" class="mt-4 text-error">{{ photosError }}</p>
        <PhotoCompare v-if="photos?.length" class="mt-7" :photos="photos" :date="day" :pose="p => t(`pose.${p}`)" :labels="{ before: t('photos.before'), after: t('photos.after'), title: t('photos.compare') }" />
        <section v-for="[date, list] in byDay" :key="date" class="mt-7">
          <h2 class="mb-2 font-semibold text-highlighted">{{ day(date) }}</h2>
          <ul class="grid grid-cols-3 gap-2"><li v-for="p in list" :key="p.id"><button type="button" class="block w-full" @click="shown = p"><img :src="p.url" :alt="t('photos.alt', { pose: t(`pose.${p.pose}`), date: day(p.takenOn) })" class="aspect-[3/4] w-full rounded-xl object-cover bg-muted"></button></li></ul>
        </section>
        <p v-if="photos && !photos.length" class="mt-6 text-toned">{{ t('photos.none') }}</p>
      </ConsentGate>
    </main>

    <USlideover v-model:open="adding" side="bottom" :title="t(`measure.${kind}`)" :description="t('progress.addText')">
      <template #body><StepperField v-model="value" :label="unit" inputmode="decimal" :decrease="t('field.amountLess')" :increase="t('field.amountMore')" :error="error || undefined" @step="step" /></template>
      <template #footer><UButton size="xl" block :loading="busy" :label="t('progress.save')" @click="save" /></template>
    </USlideover>
    <USlideover :open="!!shown" side="bottom" :title="shown && t(`pose.${shown.pose}`)" :description="shown && day(shown.takenOn)" @update:open="v => { if (!v) shown = undefined }">
      <template #body><img v-if="shown" :src="shown.url" alt="" class="mx-auto max-h-[55dvh] rounded-xl"></template>
      <template #footer><UButton size="xl" block variant="outline" color="error" icon="i-lucide-trash-2" :label="t('photos.delete')" @click="removePhoto" /></template>
    </USlideover>
  </div>
</template>
