<script setup lang="ts">
import { checkTrends } from '@buildup/shared'
import type { CheckQuestion } from '@buildup/shared'

definePageMeta({ layout: 'focus' })
const { t } = useI18n()
const route = useRoute()
const id = String(route.params.id)
const format = useFormat()
const source = useCoachData<CoachClient>(`clients/${id}`)
useTone(() => id)
const check = computed(() => source.data?.checks.find(c => c.id === route.query.check))
const before = computed(() => new Map(checkTrends((source.data?.checks ?? []).filter(c => (c.submittedAt ?? '') < (check.value?.submittedAt ?? ''))).map(x => [x.id, x.points.at(-1)!.value])))
function change(q: CheckQuestion) {
  const a = check.value?.answers?.[q.id]
  const old = before.value.get(`${q.id} ${q.kind}`)
  if (!a || old === undefined || q.kind === 'yesno') return ''
  const by = Math.round((Number(a.value) - old) * 100) / 100
  return by ? `${format.signed(by)} ${t('checks.since')}` : t('checks.same')
}
function answer(q: CheckQuestion) {
  const a = check.value?.answers?.[q.id]
  if (!a || a.value === '') return '–'
  if (a.kind === 'scale') return `${a.value}/10`
  if (a.kind === 'yesno') return t(a.value ? 'checks.yes' : 'checks.no')
  if (a.kind === 'weight') return `${format.decimal(a.value)} kg`
  if (a.kind === 'number') return `${format.decimal(a.value)} ${q.unit ?? ''}`
  if (a.kind === 'photos') return t('checks.photos', { n: a.value.length }, a.value.length)
  return a.value
}
const reply = ref('')
const busy = ref(false)
async function send() {
  busy.value = true
  await source.act('POST', `checks/${check.value!.id}/reply`, { reply: reply.value })
  busy.value = false
}
</script>

<template>
  <div class="min-h-dvh flex flex-col">
    <CoachHead :title="source.data?.name ?? ''" :back="`/coach/clienti/${id}`"><p v-if="check" class="mt-1 text-lg">{{ check.name }}, {{ format.daysAgo(new Date(check.submittedAt!).getTime()) }}</p></CoachHead>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-[max(1.5rem,var(--inset-bottom))] -mt-4">
      <CoachState :source="source">
        <p v-if="!check" class="text-lg text-toned">{{ t('coach.noCheck') }}</p>
        <template v-else>
          <dl>
            <div v-for="q in check.questions" :key="q.id" class="py-4 border-t border-default first:border-0">
              <dt class="text-toned">{{ q.label }}</dt>
              <dd class="num mt-0.5 text-xl font-semibold text-highlighted whitespace-pre-wrap">{{ answer(q) }}</dd>
              <dd v-if="change(q)" class="num text-toned">{{ change(q) }}</dd>
            </div>
          </dl>
          <div v-if="check.reply" class="mt-4 rounded-3xl bg-(--selected) p-5 text-(--selected-text)"><p class="text-sm">{{ t('coach.yourReply') }}</p><p class="mt-1 text-lg font-medium whitespace-pre-wrap">{{ check.reply }}</p></div>
          <form v-else class="mt-4 space-y-3" @submit.prevent="send">
            <label class="block"><span class="block mb-1 text-xl font-semibold text-highlighted">{{ t('coach.answer') }}</span><textarea v-model="reply" rows="5" required maxlength="4000" class="w-full rounded-2xl bg-muted p-4 text-lg text-highlighted focus:outline-2 outline-primary resize-none" /></label>
            <UButton size="xl" block type="submit" icon="i-lucide-send" :loading="busy" :label="t('coach.sendReply')" />
          </form>
        </template>
      </CoachState>
    </main>
  </div>
</template>
