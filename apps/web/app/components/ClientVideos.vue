<script setup lang="ts">
import { filledMoments } from '@buildup/shared'
import type { Moment } from '@buildup/shared'

/** Video di tecnica girati dal cliente. Quelli senza commento vengono prima. */
const props = defineProps<{ clientId: string }>()
interface FormVideo { id: string, exerciseName: string, note: string, createdAt: string, reply: string | null, repliedAt: string | null, moments: Moment[], url: string }
const { t } = useI18n()
const { attempt } = useErrors()
const { relative } = useWhen()
const { data, error, refresh } = useFetch<FormVideo[]>(() => `/api/v1/clients/${props.clientId}/form-videos`, { key: `form-videos-${props.clientId}`, default: () => [] })
const list = computed(() => [...data.value].sort((a, b) => Number(!!a.repliedAt) - Number(!!b.repliedAt)))
/** Resta mentre si passa a un'altra sezione: un commento con i segni richiede tempo. */
const drafts = useState<Record<string, { reply: string, moments: Moment[] }>>('video-drafts', () => ({}))
watch(data, all => all.forEach((v) => { if (!v.repliedAt) drafts.value[v.id] ??= { reply: '', moments: [] } }), { immediate: true })
const ready = (id: string) => { const d = drafts.value[id]; return !!d && (!!d.reply.trim() || filledMoments(d.moments).length > 0) }
/** Uno alla volta: il video da commentare si scarica per intero, e possono essere 100 MB l'uno. */
const chosen = ref<string>()
const current = computed(() => list.value.find(v => v.id === chosen.value && !v.repliedAt)?.id ?? list.value.find(v => !v.repliedAt)?.id)
const sending = ref<string>()
async function send(id: string) {
  sending.value = id
  if (await attempt(() => $fetch(`/api/v1/form-videos/${id}/reply` as string, { method: 'POST', body: drafts.value[id] }))) { await refresh(); Reflect.deleteProperty(drafts.value, id); clearNuxtData('today') }
  sending.value = undefined
}
</script>

<template>
  <section v-if="list.length || error" class="mb-12" aria-labelledby="videos">
    <h2 id="videos" class="mb-4 text-lg font-semibold text-highlighted">{{ t('technique.title') }}</h2>
    <p v-if="error" role="alert" class="text-error">{{ t('technique.error') }}</p>
    <ul class="space-y-12">
      <li v-for="v in list" :key="v.id" class="grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
        <VideoReview v-if="drafts[v.id] && v.id === current" v-model="drafts[v.id]!.moments" :src="v.url" :label="t('technique.video', { name: v.exerciseName })" />
        <MomentPlayer v-else :src="v.url" :label="t('technique.video', { name: v.exerciseName })" :moments="v.moments" :title="t('marks.yours')" :go-to="time => t('marks.goTo', { time })" />
        <div>
          <h3 class="text-lg font-semibold text-highlighted">{{ v.exerciseName }}</h3>
          <p class="text-sm text-muted">{{ t('technique.sent', { when: relative(v.createdAt) }) }}</p>
          <p v-if="v.note" class="mt-2 text-highlighted whitespace-pre-line text-pretty">{{ v.note }}</p>
          <p v-if="v.reply" class="mt-3 text-toned whitespace-pre-line"><span class="block text-sm text-muted">{{ t('technique.yours') }}</span>{{ v.reply }}</p>
          <UButton v-if="!v.repliedAt && v.id !== current" class="mt-4" variant="soft" icon="i-lucide-pencil-line" :aria-label="t('technique.comment', { name: v.exerciseName })" @click="chosen = v.id">{{ t('marks.comment') }}</UButton>
          <form v-else-if="drafts[v.id] && !v.repliedAt" class="mt-4" @submit.prevent="send(v.id)">
            <UTextarea v-model="drafts[v.id]!.reply" :aria-label="t('technique.comment', { name: v.exerciseName })" :placeholder="t('technique.placeholder')" autoresize :rows="3" maxlength="2000" class="w-full" />
            <p class="mt-1 text-sm text-muted">{{ t('marks.help') }}</p>
            <UButton type="submit" class="mt-3" :loading="sending === v.id" :disabled="!ready(v.id)">{{ t('technique.send') }}</UButton>
          </form>
        </div>
      </li>
    </ul>
  </section>
</template>
