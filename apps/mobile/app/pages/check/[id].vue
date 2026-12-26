<script setup lang="ts">
import { checkTrends, invalidAnswers, parseDecimal, stepDecimal } from '@buildup/shared'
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
/** Testo dei campi numerici mentre si scrive: "7," non è ancora un numero. */
const typed = reactive<Record<string, string>>({})
const wrong = ref<string[]>([])
const error = ref('')
const busy = ref(false)
const draft = ref<'saved' | 'saving' | 'error'>('saved')
const numeric = check.value?.questions.filter(q => q.kind === 'weight' || q.kind === 'number') ?? []
for (const q of numeric) {
  const saved = answers.value[q.id]
  if (saved?.kind === q.kind) typed[q.id] = format.decimal(String(saved.value))
}
const all = await db.checks()
/** La stessa risposta nei check inviati prima di questo. */
const before = new Map(checkTrends(all.filter(c => c.id !== id && (!check.value?.submittedAt || (c.submittedAt ?? '') < check.value.submittedAt))).map(x => [x.id, x.points.at(-1)!.value]))
const previous = (q: CheckQuestion) => before.get(`${q.id} ${q.kind}`)
function compare(q: CheckQuestion) {
  const a = check.value!.answers?.[q.id]
  const old = previous(q)
  if (!a || old === undefined || q.kind === 'yesno') return ''
  const change = Math.round((Number(a.value) - old) * 100) / 100
  return change ? `${format.signed(change)} ${t('checks.since')}` : t('checks.same')
}
function hint(q: CheckQuestion) {
  const old = previous(q)
  if (old === undefined) return ''
  const value = q.kind === 'scale' ? t('checks.outOfTen', { n: old }) : q.kind === 'yesno' ? t(old ? 'checks.yes' : 'checks.no') : `${format.number(old)} ${q.kind === 'weight' ? 'kg' : q.unit ?? ''}`
  return t('checks.lastTime', { value })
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
function setNumber(q: CheckQuestion, value: string) {
  typed[q.id] = value
  const parsed = parseDecimal(value)
  answer(q, parsed.ok ? { kind: q.kind as 'weight' | 'number', value: parsed.value } : undefined)
}
function step(q: CheckQuestion, direction: 1 | -1) {
  const now = parseDecimal(typed[q.id] ?? '')
  const last = previous(q) ?? (q.kind === 'weight' ? account.extras?.measurements.filter(m => m.kind === 'weight').at(-1)?.value ?? '70' : '0')
  // Ore, bicchieri e passi hanno ordini di grandezza diversi: il passo segue il valore.
  const size = Number(now.ok ? now.value : last)
  const by = q.kind === 'weight' ? '0.1' : size >= 1000 ? '500' : size >= 100 ? '10' : size >= 20 ? '1' : '0.5'
  setNumber(q, format.decimal(now.ok || !Number(last) ? stepDecimal(now.ok ? now.value : '0', by, direction) : String(last)))
}
const photosOf = (q: CheckQuestion) => { const a = answers.value[q.id]; return a?.kind === 'photos' ? a.value : [] }
async function send() {
  const unreadable = numeric.filter(q => typed[q.id]?.trim() && !parseDecimal(typed[q.id]!).ok).map(q => q.id)
  wrong.value = [...invalidAnswers(check.value!.questions, answers.value), ...unreadable]
  if (wrong.value.length) {
    error.value = t('checks.incomplete')
    await nextTick()
    document.getElementById(`q-${wrong.value[0]}`)?.scrollIntoView({ block: 'center' })
    return
  }
  busy.value = true
  error.value = ''
  try {
    await account.api.call('POST', `/api/v1/client/checks/${id}`, { answers: answers.value, day: isoDay() })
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
  if (a.kind === 'number') return `${format.decimal(a.value)} ${q.unit ?? ''}`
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
        <dl class="space-y-7"><div v-for="q in check.questions" :key="q.id"><dt class="text-toned">{{ q.label }}</dt><dd class="num mt-0.5 flex flex-wrap items-baseline justify-between gap-x-4"><span class="text-xl font-semibold text-highlighted whitespace-pre-line">{{ show(q) }}</span><span class="text-sm text-toned">{{ compare(q) }}</span></dd><dd v-if="q.kind === 'scale' && check.answers[q.id]"><ScaleBar class="mt-2" :value="Number(check.answers[q.id]!.value)" /></dd></div></dl>
      </template>
      <ConsentGate v-else kind="health">
        <ol class="space-y-9">
          <li v-for="q in check.questions" :id="`q-${q.id}`" :key="q.id">
            <component :is="q.kind === 'text' ? 'label' : 'fieldset'" class="block">
              <component :is="q.kind === 'text' ? 'span' : 'legend'" class="block mb-3 text-xl font-semibold text-highlighted text-pretty">{{ q.label }}<span v-if="!q.required" class="ml-2 text-base font-normal text-muted">{{ t('checks.optional') }}</span><span v-if="hint(q)" class="num block mt-1 text-base font-normal text-muted">{{ hint(q) }}</span></component>
              <div v-if="q.kind === 'scale'" class="grid grid-cols-5 gap-2">
                <button v-for="n in 10" :key="n" type="button" :aria-pressed="answers[q.id]?.value === n" class="num text-lg" :class="[choice, answers[q.id]?.value === n ? 'tone-button text-white' : 'bg-muted text-highlighted']" @click="answer(q, { kind: 'scale', value: n })">{{ n }}</button>
              </div>
              <div v-else-if="q.kind === 'yesno'" class="grid grid-cols-2 gap-2">
                <button v-for="v in [true, false]" :key="String(v)" type="button" :aria-pressed="answers[q.id]?.value === v" class="text-lg" :class="[choice, answers[q.id]?.value === v ? 'tone-button text-white' : 'bg-muted text-highlighted']" @click="answer(q, { kind: 'yesno', value: v })">{{ t(v ? 'checks.yes' : 'checks.no') }}</button>
              </div>
              <StepperField v-else-if="q.kind === 'weight' || q.kind === 'number'" :model-value="typed[q.id] ?? ''" :label="q.kind === 'weight' ? 'kg' : q.unit || q.label" inputmode="decimal" :decrease="t('field.amountLess')" :increase="t('field.amountMore')" @update:model-value="v => setNumber(q, v)" @step="d => step(q, d)" />
              <template v-else-if="q.kind === 'photos'">
                <ConsentGate v-if="account.extras?.photosAvailable" kind="photos">
                  <PhotoAdd v-if="photosOf(q).length < 3" @added="p => answer(q, { kind: 'photos', value: [...photosOf(q), p] })" />
                  <p v-if="photosOf(q).length" role="status" class="mt-2 text-toned">{{ t('checks.photos', { n: photosOf(q).length }, photosOf(q).length) }}</p>
                </ConsentGate>
                <p v-else class="text-toned">{{ t('photos.unavailable') }}</p>
              </template>
              <textarea v-else rows="3" maxlength="4000" :value="String(answers[q.id]?.value ?? '')" class="w-full rounded-2xl bg-muted p-4 text-lg text-highlighted focus:outline-2 outline-primary resize-none" @input="answer(q, { kind: 'text', value: text($event) })" />
            </component>
            <p v-if="wrong.includes(q.id)" role="alert" class="mt-2 text-error">{{ t(typed[q.id]?.trim() ? 'error.format' : 'checks.missing') }}</p>
          </li>
        </ol>
        <p v-if="error" role="alert" class="mt-6 text-error">{{ error }}</p>
        <UButton class="mt-6" size="xl" block :loading="busy" :label="t('checks.send')" @click="send" />
      </ConsentGate>
    </main>
  </div>
</template>
