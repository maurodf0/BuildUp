<script setup lang="ts">
import { newId } from '@buildup/shared'

/** Tre pose. La foto va diretta all'archivio privato con un indirizzo che scade. */
const emit = defineEmits<{ added: [id: string] }>()
const account = useAccountStore()
const problem = useProblem()
const { t } = useI18n()
const busy = ref('')
const error = ref('')
const POSES = ['front', 'side', 'back'] as const
async function add(pose: typeof POSES[number], event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  busy.value = pose
  error.value = ''
  try {
    const photo = await preparePhoto(file)
    const id = newId()
    const { uploadUrl } = await account.api.call<{ uploadUrl: string }>('POST', '/api/v1/client/photos', { id, pose, takenOn: isoDay(), size: photo.size })
    const sent = await fetch(uploadUrl, { method: 'PUT', body: photo, headers: { 'content-type': 'image/jpeg' } }).catch(() => undefined)
    if (!sent?.ok) throw new Error('upload')
    await account.api.call('POST', `/api/v1/client/photos/${id}`)
    emit('added', id)
  }
  catch (e) { error.value = e instanceof Error && e.message === 'upload' ? t('photos.failed') : problem(e) }
  finally { busy.value = '' }
}
</script>

<template>
  <div>
    <div class="grid grid-cols-3 gap-2">
      <label v-for="pose in POSES" :key="pose" class="relative flex flex-col items-center justify-center gap-1 h-24 rounded-2xl bg-muted font-medium text-highlighted active:bg-accented has-[:focus-visible]:outline-2 outline-primary">
        <UIcon :name="busy === pose ? 'i-lucide-loader-circle' : 'i-lucide-camera'" class="size-6" :class="{ 'animate-spin': busy === pose }" />{{ t(`pose.${pose}`) }}
        <input type="file" accept="image/*" class="absolute inset-0 opacity-0" :disabled="!!busy" @change="add(pose, $event)">
      </label>
    </div>
    <p v-if="error" role="alert" class="mt-2 text-error">{{ error }}</p>
  </div>
</template>
