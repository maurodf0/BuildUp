<script setup lang="ts">
import { invalidAnswers, parseDecimal, stepDecimal } from '@buildup/shared'
import type { CheckAnswers, CheckQuestion } from '@buildup/shared'
import type { RemoteCheck } from '~/db/remote'

definePageMeta({ layout: 'focus' })
const { t } = useI18n()
const { $database } = useNuxtApp()
const account = useAccountStore()
const sync = useSyncStore()
const problem = useProblem()
const format = useFormat()
const id = String(useRoute().params.id)
const db = await $database()
const check = shallowRef<RemoteCheck | undefined>((await db.checks()).find(c => c.id === id))
if (!check.value) await navigateTo('/check', { replace: true })
const answers = ref<CheckAnswers>(await db.checkDraft(id))
const weight = ref('')
const wrong = ref<string[]>([])
const error = ref('')
const busy = ref(false)
const draft = ref<'saved' | 'saving' | 'error'>('saved')
const weightQuestion = check.value?.questions.find(q => q.kind === 'weight')
if (weightQuestion) {
  const saved = answers.value[weightQuestion.id]
  if (saved?.kind === 'weight') weight.value = format.decimal(saved.value)
}
/** Le risposte si salvano mentre si scrivono: chiudere l'app non le perde. */
function answer(q: CheckQuestion, value: CheckAnswers[string] | undefined) {
  const next = { ...answers.value }
  if (value) next[q.id] = value
  else Reflect.deleteProperty(next, q.id)
  answers.value = next
  wrong.value = wrong.value.filter(x => x !== q.id)
  draft.value = 'saving'
  db.saveCheckDraft(id, next).then(() => { if (toRaw(answers.value) === next) draft.value = 'saved' }, () => { draft.value = 'error' })
}
const text = (e: Event) => (e.target as HTMLTextAreaElement).value
function setWeight(value: string) {
  weight.value = value
  const parsed = parseDecimal(value)
  answer(weightQuestion!, parsed.ok ? { kind: 'weight', value: parsed.value } : undefined)
}
const step = (direction: 1 | -1) => {
  const last = account.extras?.measurements.filter(m => m.kind === 'weight').at(-1)?.value ?? '70'
  const now = parseDecimal(weight.value)
  setWeight(format.decimal(now.ok ? stepDecimal(now.value, '0.1', direction) : last))
}
const photosOf = (q: CheckQuestion) => { const a = answers.value[q.id]; return a?.kind === 'photos' ? a.value : [] }
async function send() {
  const badWeight = weightQuestion && weight.value.trim() && !parseDecimal(weight.value).ok
  wrong.value = [...invalidAnswers(check.value!.questions, answers.value), ...(badWeight ? [weightQuestion.id] : [])]
  if (wrong.value.length) {
    error.value = t('checks.incomplete')
    await nextTick()
    document.getElementById(`q-${wrong.value[0]}`)?.scrollIntoView({ block: 'center' })
    return
  }
  busy.value = true
  error.value = ''
  try {
    await account.api.call('POST', `/api/v1/client/checks/${id}`, { answers: answers.value })
    await db.saveCheckDraft(id, null)
    await sync.run(true)
    await navigateTo('/check', { replace: true })
  }
  catch (e) { error.value = problem(e) }
  finally { busy.value = false }
}
function show(q: CheckQuestion) {
  const a = check.value!.answers?.[q.id]
  if (!a || a.value === '') return '-'
  if (a.kind === 'scale') return t('checks.outOfTen', { n: a.value })
  if (a.kind === 'yesno') return t(a.value ? 'checks.yes' : 'checks.no')
  if (a.kind === 'weight') return `${format.decimal(a.value)} kg`
  return a.kind === 'photos' ? t('checks.photos', { n: a.value.length }, a.value.length) : a.value
}
const choice = 'h-12 rounded-2xl font-semibold transition-colors duration-100'
</script>

<template>
  <div v-if="check" class="min-h-dvh flex flex-col tone-halo">
    <header class="pt-(--inset-top) mx-auto w-full max-w-xl pl-1 pr-5">
      <NuxtLink to="/check" replace class="size-12 mt-1 grid place-items-center rounded-full text-toned active:bg-muted" :aria-label="t('checks.back')"><UIcon name="i-lucide-arrow-left" class="size-6" /></NuxtLink>
      <h1 class="pl-4 text-3xl font-bold tracking-tight text-highlighted">{{ check.name }}</h1>
      <SaveStatus v-if="!check.answers && Object.keys(answers).length" class="pl-4 mt-1" :state="draft" :label="t(`save.${draft}`)" />
    </header>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pt-5 pb-8">
      <template v-if="check.answers">
        <section v-if="check.reply" class="mb-7 rounded-3xl tone-button text-white p-5"><h2>{{ t('checks.replyFrom', { coach: account.extras?.coach }) }}</h2><p class="mt-1 text-lg font-medium whitespace-pre-line">{{ check.reply }}</p></section>
        <dl class="space-y-5"><div v-for="q in check.questions" :key="q.id"><dt class="text-toned">{{ q.label }}</dt><dd class="num text-lg font-semibold text-highlighted whitespace-pre-line">{{ show(q) }}</dd></div></dl>
      </template>
      <ConsentGate v-else kind="health">
        <ol class="space-y-9">
          <li v-for="q in check.questions" :id="`q-${q.id}`" :key="q.id">
            <component :is="q.kind === 'text' ? 'label' : 'fieldset'" class="block">
              <component :is="q.kind === 'text' ? 'span' : 'legend'" class="block mb-3 text-xl font-semibold text-highlighted text-pretty">{{ q.label }}<span v-if="!q.required" class="ml-2 text-base font-normal text-muted">{{ t('checks.optional') }}</span></component>
              <div v-if="q.kind === 'scale'" class="grid grid-cols-5 gap-2">
                <button v-for="n in 10" :key="n" type="button" :aria-pressed="answers[q.id]?.value === n" class="num text-lg" :class="[choice, answers[q.id]?.value === n ? 'tone-button text-white' : 'bg-muted text-highlighted']" @click="answer(q, { kind: 'scale', value: n })">{{ n }}</button>
              </div>
              <div v-else-if="q.kind === 'yesno'" class="grid grid-cols-2 gap-2">
                <button v-for="v in [true, false]" :key="String(v)" type="button" :aria-pressed="answers[q.id]?.value === v" class="text-lg" :class="[choice, answers[q.id]?.value === v ? 'tone-button text-white' : 'bg-muted text-highlighted']" @click="answer(q, { kind: 'yesno', value: v })">{{ t(v ? 'checks.yes' : 'checks.no') }}</button>
              </div>
              <StepperField v-else-if="q.kind === 'weight'" :model-value="weight" label="kg" inputmode="decimal" :decrease="t('field.amountLess')" :increase="t('field.amountMore')" @update:model-value="setWeight" @step="step" />
              <template v-else-if="q.kind === 'photos'">
                <ConsentGate v-if="account.extras?.photosAvailable" kind="photos">
                  <PhotoAdd v-if="photosOf(q).length < 3" @added="p => answer(q, { kind: 'photos', value: [...photosOf(q), p] })" />
                  <p v-if="photosOf(q).length" role="status" class="mt-2 text-toned">{{ t('checks.photos', { n: photosOf(q).length }, photosOf(q).length) }}</p>
                </ConsentGate>
                <p v-else class="text-toned">{{ t('photos.unavailable') }}</p>
              </template>
              <textarea v-else rows="3" maxlength="4000" :value="String(answers[q.id]?.value ?? '')" class="w-full rounded-2xl bg-muted p-4 text-lg text-highlighted focus:outline-2 outline-primary resize-none" @input="answer(q, { kind: 'text', value: text($event) })" />
            </component>
            <p v-if="wrong.includes(q.id)" role="alert" class="mt-2 text-error">{{ t(q.kind === 'weight' ? 'error.format' : 'checks.missing') }}</p>
          </li>
        </ol>
        <p v-if="error" role="alert" class="mt-6 text-error">{{ error }}</p>
        <UButton class="mt-6" size="xl" block :loading="busy" :label="t('checks.send')" @click="send" />
      </ConsentGate>
    </main>
  </div>
</template>
