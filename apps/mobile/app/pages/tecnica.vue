<script setup lang="ts">
import { newId } from '@buildup/shared'
import type { Moment } from '@buildup/shared'

/** Il cliente si riprende, il coach commenta. Il file va diretto all'archivio privato: qui serve la rete. */
interface FormVideo { id: string, exerciseName: string, note: string, createdAt: string, reply: string | null, repliedAt: string | null, /** Assente nei server precedenti. */ moments?: Moment[], url: string }
const MAX = 100_000_000
const TYPES = ['video/mp4', 'video/webm', 'video/quicktime']
const { t } = useI18n()
const account = useAccountStore()
const store = useWorkoutStore()
const problem = useProblem()
const format = useFormat()
useTone(() => undefined)
const videos = shallowRef<FormVideo[]>()
const listError = ref('')
async function load() {
  listError.value = ''
  try { videos.value = await account.api.call<FormVideo[]>('GET', '/api/v1/client/videos') }
  catch (e) { listError.value = problem(e) }
}
const consent = useConsent('videos')
watch(consent.granted, g => g && load(), { immediate: true })
const exercises = computed(() => [...store.today?.content.exercises ?? []].sort((a, b) => a.name.localeCompare(b.name)))
const exerciseId = ref('')
const note = ref('')
const file = shallowRef<File>()
const progress = ref<number>()
const error = ref('')
function pick(event: Event) {
  const input = event.target as HTMLInputElement
  const chosen = input.files?.[0]
  input.value = ''
  if (!chosen) return
  error.value = !TYPES.includes(chosen.type) ? t('technique.type') : chosen.size > MAX ? t('technique.big') : ''
  file.value = error.value ? undefined : chosen
}
const upload = (url: string, body: File) => new Promise<boolean>((resolve) => {
  const request = new XMLHttpRequest()
  request.open('PUT', url)
  request.setRequestHeader('content-type', body.type)
  request.upload.onprogress = (e) => { progress.value = Math.round(e.loaded / e.total * 100) }
  request.onloadend = () => resolve(request.status === 200)
  request.send(body)
})
async function send() {
  const exercise = exercises.value.find(e => e.id === exerciseId.value)
  if (!exercise || !file.value) return
  progress.value = 0
  error.value = ''
  try {
    const id = newId()
    const { uploadUrl } = await account.api.call<{ uploadUrl: string }>('POST', '/api/v1/client/videos', { id, exerciseId: exercise.id, exerciseName: exercise.name, note: note.value, type: file.value.type, size: file.value.size })
    if (!await upload(uploadUrl, file.value)) throw new Error('upload')
    await account.api.call('POST', `/api/v1/client/videos/${id}`)
    file.value = undefined
    note.value = ''
    await load()
  }
  catch (e) { error.value = e instanceof Error && e.message === 'upload' ? t('technique.failed') : problem(e) }
  finally { progress.value = undefined }
}
const removing = ref<FormVideo>()
async function remove() {
  const { id } = removing.value!
  removing.value = undefined
  try { await account.api.call('DELETE', `/api/v1/client/videos/${id}`) }
  catch (e) { listError.value = problem(e) }
  await load()
}
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('technique.title')" :done="{}"><p class="text-pretty">{{ t('technique.text', { coach: account.extras?.coach ?? '' }) }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-10 -mt-4">
      <ConsentGate kind="videos" @granted="load">
        <form class="space-y-4" @submit.prevent="send">
          <label class="block"><span class="block mb-1 text-toned">{{ t('technique.exercise') }}</span>
            <select v-model="exerciseId" required class="w-full h-14 rounded-2xl bg-muted px-4 text-lg text-highlighted focus:outline-2 outline-primary"><option value="" disabled>{{ t('technique.choose') }}</option><option v-for="e in exercises" :key="e.id" :value="e.id">{{ e.name }}</option></select>
          </label>
          <label class="relative flex items-center gap-4 min-h-18 rounded-3xl bg-muted px-5 py-3 active:bg-accented has-[:focus-visible]:outline-2 outline-primary">
            <UIcon :name="file ? 'i-lucide-check' : 'i-lucide-video'" class="size-7 shrink-0 text-(--selected-text)" />
            <span class="flex-1 min-w-0"><span class="block text-lg font-semibold text-highlighted truncate">{{ t(file ? 'technique.ready' : 'technique.pick') }}</span><span class="block text-sm text-toned">{{ file ? t('technique.size', { n: format.number(file.size / 1_000_000) }) : t('technique.limit') }}</span></span>
            <input type="file" accept="video/*" class="absolute inset-0 opacity-0" :disabled="progress !== undefined" :aria-label="t('technique.pick')" @change="pick">
          </label>
          <label class="block"><span class="block mb-1 text-toned">{{ t('technique.note') }}</span><textarea v-model="note" rows="2" maxlength="500" class="w-full rounded-2xl bg-muted px-4 py-3 text-lg text-highlighted focus:outline-2 outline-primary" :placeholder="t('technique.noteHint')" /></label>
          <p v-if="error" role="alert" class="text-error">{{ error }}</p>
          <div v-if="progress !== undefined" role="status" class="num"><p class="mb-2 text-toned">{{ t('technique.sending', { n: progress }) }}</p><div class="h-2.5 rounded-full bg-accented overflow-hidden"><div class="h-full tone-button origin-left transition-transform duration-150" :style="{ transform: `scaleX(${progress / 100})` }" /></div></div>
          <UButton v-else type="submit" size="xl" block :disabled="!file || !exerciseId" :label="t('technique.send')" />
        </form>
        <p v-if="listError" role="alert" class="mt-8 text-error">{{ listError }}</p>
        <ul v-if="videos?.length" class="mt-10 space-y-9">
          <li v-for="v in videos" :key="v.id">
            <div class="mb-2 flex items-center gap-3"><div class="flex-1 min-w-0"><h2 class="text-lg font-semibold text-highlighted">{{ v.exerciseName }}</h2><p class="text-sm text-muted">{{ format.shortDay(Date.parse(v.createdAt)) }}</p></div><UButton variant="ghost" color="neutral" size="xl" icon="i-lucide-trash-2" :aria-label="t('technique.remove', { name: v.exerciseName })" @click="removing = v" /></div>
            <MomentPlayer :src="v.url" :label="v.exerciseName" :moments="v.moments ?? []" :title="t('technique.moments', { coach: account.extras?.coach ?? '' })" :go-to="time => t('technique.goTo', { time })" />
            <p v-if="v.note" class="mt-3 text-toned whitespace-pre-line">{{ v.note }}</p>
            <div v-if="v.reply" class="mt-3 rounded-3xl tone-button text-white p-5"><h3>{{ t('technique.from', { coach: account.extras?.coach ?? '' }) }}</h3><p class="mt-1 text-lg font-medium whitespace-pre-line text-pretty">{{ v.reply }}</p></div>
            <p v-else-if="!v.repliedAt" class="mt-2 text-muted">{{ t('technique.waiting') }}</p>
          </li>
        </ul>
      </ConsentGate>
    </main>
    <USlideover :open="!!removing" side="bottom" :title="t('technique.removeTitle')" :description="t('technique.removeText')" @update:open="v => { if (!v) removing = undefined }">
      <template #footer><div class="w-full space-y-2"><UButton size="xl" block color="error" :label="t('technique.removeAction')" @click="remove" /><UButton size="xl" block variant="ghost" color="neutral" :label="t('edit.cancel')" @click="removing = undefined" /></div></template>
    </USlideover>
  </div>
</template>
