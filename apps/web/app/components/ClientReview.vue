<script setup lang="ts">
/** Recensione: la chiede il coach, la scrive il cliente, la pubblica il coach. Il testo qui non si modifica. */
const props = defineProps<{ data: ClientDetail }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { relative } = useWhen()
const removing = ref(false)
const path = `/api/v1/clients/${props.data.id}/review` as string
const ask = () => attempt(async () => { await $fetch(path, { method: 'POST' }); emit('changed') })
const publish = (published: boolean) => attempt(async () => { await $fetch(path, { method: 'PATCH', body: { published } }); emit('changed') })
const remove = () => attempt(async () => { await $fetch(path, { method: 'DELETE' }); emit('changed') })
</script>

<template>
  <section aria-labelledby="review">
    <h2 id="review" class="text-lg font-semibold text-highlighted">{{ t('review.title') }}</h2>
    <template v-if="!data.review">
      <p class="mt-1 max-w-prose text-toned text-pretty">{{ t(data.joined ? 'review.askText' : 'review.notJoined') }}</p>
      <UButton v-if="data.joined" class="mt-3" variant="soft" icon="i-lucide-quote" loading-auto @click="ask">{{ t('review.ask') }}</UButton>
    </template>
    <p v-else-if="!data.review.text" class="mt-1 flex flex-wrap items-center gap-x-4 text-toned">{{ t('review.waiting', { when: relative(data.review.askedAt) }) }}<UButton variant="ghost" color="neutral" @click="remove">{{ t('review.cancel') }}</UButton></p>
    <template v-else>
      <blockquote class="mt-3 max-w-prose rounded-3xl bg-muted p-5"><p class="text-lg text-highlighted whitespace-pre-line">{{ data.review.text }}</p><footer class="mt-3 font-semibold text-highlighted">{{ data.review.shownName }}</footer></blockquote>
      <p class="mt-3 text-toned">{{ t(data.review.publishedAt ? 'review.published' : 'review.pending') }}</p>
      <div class="mt-2 flex flex-wrap gap-2">
        <UButton v-if="!data.review.publishedAt" icon="i-lucide-globe" loading-auto @click="publish(true)">{{ t('review.publish') }}</UButton>
        <UButton v-else variant="soft" loading-auto @click="publish(false)">{{ t('review.hide') }}</UButton>
        <UButton variant="ghost" color="neutral" @click="removing = true">{{ t('review.discard') }}</UButton>
      </div>
    </template>
    <ConfirmDialog v-model:open="removing" :title="t('review.discardTitle')" :text="t('review.discardText')" :action="t('review.discard')" @confirm="remove" />
  </section>
</template>
