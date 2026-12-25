<script setup lang="ts">
import { parseDecimal } from '@buildup/shared'

const { t } = useI18n()
const route = useRoute()
const { decimal } = useWhen()
const { message } = useErrors()
const { me } = useMe()
const { exercises, error, status, refresh } = useExercises()
const query = ref('')
const muscle = ref('all')
const ownOnly = ref(false)
const rows = computed(() => searchExercises(exercises.value, query.value).filter(e => (muscle.value === 'all' || e.muscle === muscle.value) && (!ownOnly.value || e.own)))
const options = (list: string[]) => list.map(v => ({ value: v, label: v.charAt(0).toUpperCase() + v.slice(1) }))

const blank = () => ({ name: '', muscle: 'petto', equipment: 'bilanciere', measure: 'reps' as 'reps' | 'seconds', loaded: true, each: false, step: '2,5', videoUrl: '', videoKey: undefined as string | null | undefined })
const form = reactive(blank())
const editing = ref<string>()
const open = ref(false)
const formError = ref('')
const hasOwnVideo = ref(false)
const busy = ref(false)
const uploading = ref(false)
function start(e?: LibraryExercise) {
  Object.assign(form, e ? { name: e.name, muscle: e.muscle, equipment: e.equipment, measure: e.measure, loaded: e.loaded, each: e.loadNote === 'each', step: decimal(e.step), videoUrl: e.videoOwn ? '' : e.videoUrl ?? '', videoKey: undefined } : blank())
  // La copia di un esercizio non eredita il video caricato: appartiene all'originale.
  hasOwnVideo.value = !!e?.own && e.videoOwn
  editing.value = e?.own ? e.id : undefined
  formError.value = ''
  open.value = true
}
watch(() => route.query.nuovo, (v) => { if (v) { start(); void navigateTo({ query: {} }, { replace: true }) } }, { immediate: true })
async function save() {
  const step = parseDecimal(form.step)
  if (!step.ok || Number(step.value) <= 0) { formError.value = t('exercises.badStep'); return }
  busy.value = true
  formError.value = ''
  const { each, ...rest } = form
  try {
    await $fetch(editing.value ? `/api/v1/exercises/${editing.value}` as string : '/api/v1/exercises', {
      method: editing.value ? 'PATCH' : 'POST', body: { ...rest, step: step.value, loadNote: form.loaded && each ? 'each' : null, videoUrl: form.videoUrl.trim() || null },
    })
    open.value = false
    await refresh()
  }
  catch (e) { formError.value = message(e) }
  finally { busy.value = false }
}
async function archive() {
  busy.value = true
  try { await $fetch(`/api/v1/exercises/${editing.value}` as string, { method: 'PATCH', body: { archived: true } }); open.value = false; await refresh() }
  catch (e) { formError.value = message(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-12 max-w-6xl">
    <PageHead :title="t('nav.exercises')"><UButton icon="i-lucide-plus" @click="start()">{{ t('exercises.add') }}</UButton></PageHead>
    <PageState :pending="status === 'pending'" :error="error" :has-data="exercises.length > 0" @retry="refresh()">
      <div class="flex flex-wrap items-center gap-3 mb-4">
        <UInput v-model="query" type="search" icon="i-lucide-search" :placeholder="t('exercises.search')" :aria-label="t('exercises.search')" class="w-full sm:w-72" />
        <USelect v-model="muscle" :items="[{ value: 'all', label: t('exercises.allMuscles') }, ...options(MUSCLES)]" :aria-label="t('exercises.muscle')" class="w-48" />
        <USwitch v-model="ownOnly" :label="t('exercises.onlyOwn')" />
        <p class="num text-sm text-muted sm:ml-auto" role="status">{{ t('exercises.count', { n: rows.length }, rows.length) }}</p>
      </div>
      <EmptyState v-if="!rows.length" :title="t('exercises.noMatch')" :text="t('exercises.noMatchText')"><UButton variant="soft" @click="start(); form.name = query">{{ t('exercises.add') }}</UButton></EmptyState>
      <ul v-else class="grid lg:grid-cols-2 gap-x-12">
        <li v-for="e in rows" :key="e.id" class="flex items-center gap-3 border-b border-default min-h-14">
          <div class="min-w-0 flex-1 py-2">
            <p class="font-medium text-highlighted">{{ e.name }}</p>
            <p class="text-sm text-muted">{{ e.muscle }}, {{ e.equipment }}<template v-if="e.own"> · <span class="text-(--selected-text) font-medium">{{ t('exercises.own') }}</span></template></p>
          </div>
          <UButton v-if="e.videoUrl" variant="ghost" color="neutral" icon="i-lucide-play" :to="e.videoUrl" target="_blank" rel="noreferrer" :aria-label="t('exercises.watch', { name: e.name })" />
          <UButton variant="ghost" color="neutral" :icon="e.own ? 'i-lucide-pencil' : 'i-lucide-copy'" :aria-label="t(e.own ? 'exercises.edit' : 'exercises.customize', { name: e.name })" @click="start(e)" />
        </li>
      </ul>
    </PageState>
    <USlideover v-model:open="open" side="right" :title="t(editing ? 'exercises.editTitle' : 'exercises.add')" :description="t('exercises.formText')">
      <template #body>
        <form id="exercise" class="space-y-4" @submit.prevent="save">
          <UFormField :label="t('exercises.name')"><UInput v-model="form.name" class="w-full" required maxlength="120" /></UFormField>
          <div class="grid grid-cols-2 gap-3">
            <UFormField :label="t('exercises.muscle')"><USelect v-model="form.muscle" :items="options(MUSCLES)" class="w-full" /></UFormField>
            <UFormField :label="t('exercises.equipment')"><USelect v-model="form.equipment" :items="options(EQUIPMENT)" class="w-full" /></UFormField>
          </div>
          <UFormField :label="t('exercises.measure')"><USelect v-model="form.measure" :items="[{ value: 'reps', label: t('exercises.reps') }, { value: 'seconds', label: t('exercises.seconds') }]" class="w-full" /></UFormField>
          <USwitch v-model="form.loaded" :label="t('exercises.loaded')" :description="t('exercises.loadedText')" />
          <template v-if="form.loaded">
            <USwitch v-model="form.each" :label="t('exercises.each')" />
            <UFormField :label="t('exercises.step')" :help="t('exercises.stepHelp')"><UInput v-model="form.step" inputmode="decimal" class="w-32" /></UFormField>
          </template>
          <VideoField v-if="me?.coach?.canUpload" v-model:video-key="form.videoKey" v-model:busy="uploading" :has-video="hasOwnVideo" />
          <UFormField v-if="!(form.videoKey ?? (hasOwnVideo && form.videoKey === undefined))" :label="t('exercises.video')" :hint="t('state.optional')" :help="t('exercises.videoHelp')"><UInput v-model="form.videoUrl" type="url" pattern="https://.*" placeholder="https://" class="w-full" /></UFormField>
          <p v-if="formError" role="alert" class="text-error font-medium">{{ formError }}</p>
        </form>
      </template>
      <template #footer>
        <UButton type="submit" form="exercise" :loading="busy" :disabled="uploading">{{ t('action.save') }}</UButton>
        <UButton v-if="editing" variant="ghost" color="error" :disabled="busy" @click="archive">{{ t('exercises.archive') }}</UButton>
      </template>
    </USlideover>
  </div>
</template>
