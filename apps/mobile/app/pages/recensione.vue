<script setup lang="ts">
import { reviewInputSchema } from '@buildup/shared'

const { t } = useI18n()
const account = useAccountStore()
const sync = useSyncStore()
const problem = useProblem()
useTone(() => undefined)
const coach = computed(() => account.extras?.coach ?? '')
const review = computed(() => account.extras?.review)
const form = reactive({ text: review.value?.text ?? '', shownName: review.value?.shownName ?? account.user?.name.split(' ')[0] ?? '' })
/** Il consenso si chiede di nuovo a ogni invio: vale per quel testo. */
const consent = ref(false)
const busy = ref('')
const error = ref('')
async function act(name: string, job: () => Promise<unknown>) {
  busy.value = name
  error.value = ''
  try { await job(); await sync.run(true); await navigateTo('/', { replace: true }) }
  catch (e) { error.value = problem(e) }
  finally { busy.value = '' }
}
function send() {
  const body = reviewInputSchema.safeParse(form)
  if (!body.success) { error.value = t('review.needText'); return }
  if (!consent.value) { error.value = t('review.needConsent'); return }
  void act('send', () => account.api.call('PUT', '/api/v1/client/review', { ...body.data, consent: true }))
}
watch([form, consent], () => { error.value = '' })
const withdraw = () => act('withdraw', () => account.api.call('DELETE', '/api/v1/client/review'))
const field = 'mt-2 w-full rounded-2xl bg-muted p-4 text-lg text-highlighted focus:outline-2 outline-primary'
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('review.title')"><p v-if="review" class="text-pretty">{{ t(review.published ? 'review.published' : review.sent ? 'review.sent' : 'review.text', { coach }) }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-10 -mt-4">
      <form v-if="review" class="space-y-6" @submit.prevent="send">
        <label class="block"><span class="font-semibold text-highlighted">{{ t('review.words') }}</span><span class="block text-sm text-muted">{{ t('review.health') }}</span><textarea v-model="form.text" rows="6" maxlength="600" class="resize-none" :class="field" /></label>
        <label class="block"><span class="font-semibold text-highlighted">{{ t('review.shown') }}</span><span class="block text-sm text-muted">{{ t('review.shownHint') }}</span><input v-model="form.shownName" maxlength="60" class="h-14 !py-0" :class="field"></label>
        <label class="flex items-start gap-4"><input v-model="consent" type="checkbox" class="mt-0.5 size-7 shrink-0 accent-(--tone)"><span class="text-highlighted text-pretty">{{ t('review.consent') }}</span></label>
        <p v-if="error" role="alert" class="font-medium text-error">{{ error }}</p>
        <div class="space-y-2">
          <UButton type="submit" size="xl" block :loading="busy === 'send'" :label="review.sent ? t('review.update') : t('review.send', { coach })" />
          <UButton v-if="review.sent" size="xl" block variant="ghost" color="error" :loading="busy === 'withdraw'" :label="t('review.withdraw')" @click="withdraw" />
        </div>
      </form>
      <UButton class="mt-4" size="xl" block variant="ghost" color="neutral" to="/profilo" replace :label="t('person.back')" />
    </main>
  </div>
</template>
