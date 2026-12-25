<script setup lang="ts">
const props = defineProps<{ hasVideo: boolean }>()
/** undefined = non toccato, null = tolto, testo = nuovo file caricato. */
const videoKey = defineModel<string | null | undefined>('videoKey')
const busy = defineModel<boolean>('busy', { default: false })
const { t } = useI18n()
const { message } = useErrors()
const picker = useTemplateRef<HTMLInputElement>('picker')
const progress = ref(0)
const error = ref('')
const present = computed(() => !!videoKey.value || (props.hasVideo && videoKey.value === undefined))
let request: XMLHttpRequest | undefined
onBeforeUnmount(() => request?.abort())

/** XMLHttpRequest e non fetch: serve sapere a che punto è l'invio. */
const send = (url: string, file: File) => new Promise<boolean>((resolve) => {
  request = new XMLHttpRequest()
  request.open('PUT', url)
  request.setRequestHeader('content-type', file.type)
  request.upload.onprogress = (e) => { progress.value = Math.round(e.loaded / e.total * 100) }
  request.onloadend = () => resolve(request!.status === 200)
  request.send(file)
})
async function pick(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  error.value = ''
  if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type)) { error.value = t('exercises.uploadType'); return }
  if (file.size > 100_000_000) { error.value = t('exercises.uploadTooBig'); return }
  busy.value = true
  progress.value = 0
  try {
    const { key, uploadUrl } = await $fetch<{ key: string, uploadUrl: string }>('/api/v1/exercises/video', { method: 'POST', body: { type: file.type, size: file.size } })
    if (await send(uploadUrl, file)) videoKey.value = key
    else error.value = t('exercises.uploadFailed')
  }
  catch (e) { error.value = message(e) }
  finally { busy.value = false }
}
</script>

<template>
  <UFormField :label="t('exercises.upload')" :hint="t('state.optional')" :help="t('exercises.uploadHelp')" :error="error || undefined">
    <input ref="picker" type="file" accept="video/mp4,video/webm,video/quicktime" class="sr-only" tabindex="-1" :aria-label="t('exercises.uploadPick')" @change="pick">
    <div v-if="busy" role="status" class="num text-sm">
      {{ t('exercises.uploading', { n: progress }) }}
      <div class="mt-1.5 h-1.5 rounded-full bg-muted overflow-hidden"><div class="h-full rounded-full tone-button origin-left transition-transform duration-150" :style="{ transform: `scaleX(${progress / 100})` }" /></div>
    </div>
    <div v-else class="flex flex-wrap items-center gap-2">
      <p v-if="present" class="flex items-center gap-1.5 text-sm font-medium text-highlighted mr-auto"><UIcon name="i-lucide-check" class="size-4 text-(--done)" />{{ t(videoKey ? 'exercises.uploadReady' : 'exercises.uploadCurrent') }}</p>
      <UButton variant="outline" color="neutral" icon="i-lucide-upload" @click="picker?.click()">{{ t(present ? 'exercises.uploadReplace' : 'exercises.uploadPick') }}</UButton>
      <UButton v-if="present" variant="ghost" color="neutral" @click="videoKey = null">{{ t('exercises.uploadRemove') }}</UButton>
    </div>
  </UFormField>
</template>
