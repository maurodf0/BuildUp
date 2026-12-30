<script setup lang="ts">
import type { Answer } from '@buildup/shared'

const { t } = useI18n()
const format = useFormat()
const account = useAccountStore()
const sync = useSyncStore()
const problem = useProblem()
const now = useNow(30_000)
useTone(() => undefined)
const events = computed(() => (account.extras?.events ?? []).filter(e => e.startsAt + e.minutes * 60_000 > now.value))
/** Quella appena toccata, finché il server non la conferma. */
const sending = ref<{ id: string, answer: Answer }>()
const error = ref('')
async function answer(id: string, value: Answer) {
  sending.value = { id, answer: value }
  error.value = ''
  try {
    await account.api.call('PUT', `/api/v1/client/events/${id}`, { answer: value })
    await sync.run(true)
  }
  catch (e) { error.value = problem(e) }
  finally { sending.value = undefined }
}
const given = (e: { id: string, answer: Answer | null }) => sending.value?.id === e.id ? sending.value.answer : e.answer
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('events.title')"><p class="text-lg text-pretty">{{ t('events.text') }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-6">
      <p v-if="error" role="alert" class="mb-4 font-medium text-error text-pretty">{{ error }}</p>
      <p v-if="!events.length" class="text-lg text-toned">{{ t('events.none') }}</p>
      <ul>
        <li v-for="e in events" :key="e.id" class="border-t border-default first:border-0 py-5">
          <h2 class="num text-xl font-semibold leading-snug text-highlighted first-letter:uppercase">{{ format.when(e.startsAt) }}</h2>
          <p class="num text-toned">{{ [e.title || e.group, t('events.minutes', { n: e.minutes }), e.place].filter(Boolean).join(', ') }}</p>
          <p v-if="e.startsAt <= now" class="mt-3 font-medium text-(--selected-text)">{{ t('events.started') }}</p>
          <div v-else role="group" :aria-label="t('events.willYou', { when: format.when(e.startsAt) })" class="mt-3 grid grid-cols-2 gap-2">
            <button
              v-for="a in ['yes', 'no'] as const" :key="a" type="button" :aria-pressed="given(e) === a" :disabled="!!sending" class="h-14 rounded-full text-lg font-semibold"
              :class="given(e) === a ? a === 'yes' ? 'tone-button text-white' : 'bg-inverted text-inverted' : 'ring-2 ring-inset ring-(--ui-border-accented) text-highlighted active:bg-muted'" @click="answer(e.id, a)"
            >
              {{ t(`events.answer.${a}`) }}
            </button>
          </div>
        </li>
      </ul>
    </main>
  </div>
</template>
