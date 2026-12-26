<script setup lang="ts">
import { measurementKindSchema, newId, parseDecimal, stepDecimal } from '@buildup/shared'
import type { MeasurementKind } from '@buildup/shared'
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
const month = ref(0)
const chosen = ref<string>()
const lift = computed(() => lifts.value.find(l => l.exerciseId === chosen.value) ?? lifts.value[0])
async function load() {
  const db = await $database()
  lifts.value = await db.lifts()
  month.value = await db.completedSince(Date.now() - 30 * 86_400_000)
}
watch(() => sync.syncedAt, load, { immediate: true })

/* Misure */
const KINDS = measurementKindSchema.options
const kind = ref<MeasurementKind>('weight')
const unit = computed(() => kind.value === 'weight' ? 'kg' : 'cm')
const points = computed(() => (account.extras?.measurements ?? []).filter(m => m.kind === kind.value).map(m => ({ at: new Date(`${m.measuredOn}T12:00`).getTime(), value: Number(m.value) })))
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
    <PageField :title="t('nav.progress')" :done="{}"><p class="num">{{ t('progress.month', { n: month }, month) }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-10">
      <div v-if="tabs.length > 1" role="group" :aria-label="t('nav.progress')" class="flex p-1 mb-6 rounded-full bg-muted">
        <button v-for="x in tabs" :key="x" type="button" :aria-pressed="tab === x" class="flex-1 h-12 rounded-full font-semibold transition-colors duration-150" :class="tab === x ? 'tone-button text-white' : 'text-toned'" @click="tab = x">{{ t(`progress.${x}`) }}</button>
      </div>

      <template v-if="tab === 'lifts'">
        <template v-if="lift">
          <LineChart :key="lift.exerciseId" :points="lift.points" :label="lift.name" unit="kg" :date="format.shortDay" :decimal="format.decimal" />
          <h2 class="mt-8 mb-1 text-xl font-semibold text-highlighted">{{ t('progress.records') }}</h2>
          <ul>
            <li v-for="l in lifts" :key="l.exerciseId" class="border-t border-default first:border-0">
              <button type="button" :aria-pressed="l === lift" class="-mx-3 w-[calc(100%+1.5rem)] px-3 min-h-16 flex items-center justify-between gap-4 text-left rounded-2xl" :class="l === lift ? 'bg-(--selected) text-(--selected-text)' : 'text-highlighted active:bg-muted'" @click="chosen = l.exerciseId">
                <span class="text-lg font-medium leading-snug">{{ l.name }}</span>
                <span class="num shrink-0 text-right"><span class="block text-lg font-bold">{{ format.decimal(l.best.weightKg!) }} × {{ l.best.amount }}</span><span class="block text-sm opacity-85">{{ format.shortDay(l.bestAt) }}</span></span>
              </button>
            </li>
          </ul>
        </template>
        <div v-else class="py-4"><h2 class="text-xl font-semibold text-highlighted">{{ t('progress.none') }}</h2><p class="mt-1 text-toned">{{ t('progress.noneText') }}</p></div>
      </template>

      <ConsentGate v-else-if="tab === 'measures'" kind="health">
        <div class="-mx-5 px-5 mb-5 flex gap-2 overflow-x-auto" role="group" :aria-label="t('progress.measures')">
          <button v-for="k in KINDS" :key="k" type="button" :aria-pressed="kind === k" class="h-12 px-4 shrink-0 rounded-full font-medium" :class="kind === k ? 'bg-(--selected) text-(--selected-text)' : 'text-toned'" @click="kind = k">{{ t(`measure.${k}`) }}</button>
        </div>
        <LineChart v-if="points.length" :key="kind" :points="points" :label="t(`measure.${kind}`)" :unit="unit" :date="format.shortDay" :decimal="format.decimal" />
        <p v-else class="py-6 text-toned">{{ t('progress.noMeasure') }}</p>
        <UButton class="mt-6" size="xl" block icon="i-lucide-plus" :label="t('progress.add')" @click="open" />
      </ConsentGate>

      <ConsentGate v-else-if="tab === 'activity'" kind="import"><ActivityPanel /></ConsentGate>

      <ConsentGate v-else kind="photos" @granted="loadPhotos">
        <PhotoAdd @added="loadPhotos" />
        <p v-if="photosError" role="alert" class="mt-4 text-error">{{ photosError }}</p>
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
