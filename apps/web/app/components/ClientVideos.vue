<script setup lang="ts">
/** Video di tecnica girati dal cliente. Quelli senza commento vengono prima. */
const props = defineProps<{ clientId: string }>()
interface FormVideo { id: string, exerciseName: string, note: string, createdAt: string, reply: string | null, url: string }
const { t } = useI18n()
const { attempt } = useErrors()
const { relative } = useWhen()
const { data, error, refresh } = useFetch<FormVideo[]>(() => `/api/v1/clients/${props.clientId}/form-videos`, { key: `form-videos-${props.clientId}`, default: () => [] })
const list = computed(() => [...data.value].sort((a, b) => Number(!!a.reply) - Number(!!b.reply)))
const replies = reactive<Record<string, string>>({})
const sending = ref<string>()
async function send(id: string) {
  sending.value = id
  if (await attempt(() => $fetch(`/api/v1/form-videos/${id}/reply` as string, { method: 'POST', body: { reply: replies[id] } }))) { Reflect.deleteProperty(replies, id); clearNuxtData('today'); await refresh() }
  sending.value = undefined
}
</script>

<template>
  <section v-if="list.length || error" class="mb-12" aria-labelledby="videos">
    <h2 id="videos" class="mb-4 text-lg font-semibold text-highlighted">{{ t('technique.title') }}</h2>
    <p v-if="error" role="alert" class="text-error">{{ t('technique.error') }}</p>
    <ul class="space-y-8">
      <li v-for="v in list" :key="v.id" class="grid gap-5 sm:grid-cols-[14rem_minmax(0,1fr)] max-w-4xl">
        <video :src="v.url" controls playsinline preload="metadata" class="w-full max-h-96 rounded-2xl bg-black object-contain" :aria-label="t('technique.video', { name: v.exerciseName })" />
        <div>
          <h3 class="font-semibold text-highlighted">{{ v.exerciseName }}</h3>
          <p class="text-sm text-muted">{{ t('technique.sent', { when: relative(v.createdAt) }) }}</p>
          <p v-if="v.note" class="mt-2 text-highlighted whitespace-pre-line text-pretty">{{ v.note }}</p>
          <p v-if="v.reply" class="mt-3 text-toned whitespace-pre-line"><span class="block text-sm text-muted">{{ t('technique.yours') }}</span>{{ v.reply }}</p>
          <form v-else class="mt-4" @submit.prevent="send(v.id)">
            <UTextarea v-model="replies[v.id]" :aria-label="t('technique.comment', { name: v.exerciseName })" :placeholder="t('technique.placeholder')" autoresize :rows="2" maxlength="2000" class="w-full" />
            <UButton type="submit" class="mt-2" :loading="sending === v.id" :disabled="!replies[v.id]?.trim()">{{ t('technique.send') }}</UButton>
          </form>
        </div>
      </li>
    </ul>
  </section>
</template>
