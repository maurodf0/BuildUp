<script setup lang="ts">
import { newId } from '@buildup/shared'
import type { CheckAnswers, CheckQuestion } from '@buildup/shared'

interface Received { id: string, clientId: string, client: string, name: string, dueOn: string, submittedAt: string | null, repliedAt: string | null, questions: CheckQuestion[], answers: CheckAnswers | null }
interface Template { id: string, name: string, questions: CheckQuestion[] }
const { t } = useI18n()
const { attempt } = useErrors()
const { data, error, status, refresh } = useFetch<Template[]>('/api/v1/check-templates', { key: 'check-templates', default: () => [] })
const { data: inbox } = useFetch<{ unread: Received[], waiting: Received[], read: Received[] }>('/api/v1/checks', { key: 'checks-inbox', query: { day: isoDay() }, default: () => ({ unread: [], waiting: [], read: [] }) })
const { relative } = useWhen()
const groups = computed(() => (['unread', 'waiting', 'read'] as const).map(id => ({ id, list: inbox.value[id] })).filter(g => g.list.length))
/** Le parole del cliente dicono subito se il check è urgente. */
const words = (c: Received) => c.questions.map(q => c.answers?.[q.id]).find(a => a?.kind === 'text' && a.value)?.value ?? ''
/** Domande pronte: un tocco e si aggiungono, poi si possono riscrivere. */
const READY: [string, CheckQuestion['kind'], string?][] = [['sleep', 'number', 'ore'], ['energy', 'scale'], ['stress', 'scale'], ['hunger', 'scale'], ['plan', 'scale'], ['calories', 'scale'], ['steps', 'number', 'passi'], ['water', 'number', 'litri'], ['pain', 'yesno'], ['weight', 'weight'], ['photos', 'photos'], ['open', 'text'],
  ['motivation', 'scale'], ['satisfaction', 'scale'], ['win', 'text'], ['next', 'text'], ['goal', 'text'], ['experience', 'text'], ['days', 'number', 'giorni'], ['minutes', 'number', 'minuti'], ['equipment', 'text'], ['likes', 'text'], ['obstacles', 'text'], ['favourite', 'text'], ['change', 'text'], ['recommend', 'scale']]
/** Check completi: si aprono già compilati, e si possono cambiare prima di salvare. */
const SETS: Record<string, string[]> = { weekly: ['plan', 'energy', 'sleep', 'stress', 'weight', 'open'], monthly: ['weight', 'photos', 'satisfaction', 'motivation', 'win', 'obstacles', 'next'], first: ['goal', 'experience', 'days', 'minutes', 'equipment', 'likes', 'obstacles'], ending: ['satisfaction', 'favourite', 'change', 'next', 'recommend'] }
function startSet(id: string) {
  Object.assign(form, { id: undefined, name: t(`checks.set.${id}.name`), questions: SETS[id]!.map((key) => { const [, kind, unit] = READY.find(r => r[0] === key)!; return { id: newId(), label: t(`checks.ready.${key}.label`), kind, required: kind === 'scale', ...(unit ? { unit } : {}) } }) })
  open.value = true
}
const ready = computed(() => READY.map(([key, kind, unit]) => ({ key, kind, unit, label: t(`checks.ready.${key}.label`) })).filter(r => !form.questions.some(q => q.label === r.label)))
function addReady(r: { kind: CheckQuestion['kind'], unit?: string, label: string }) {
  // La riga vuota di un modulo appena aperto lascia il posto alla prima domanda scelta.
  if (form.questions.length === 1 && !form.questions[0]!.label) form.questions.pop()
  form.questions.push({ id: newId(), label: r.label, kind: r.kind, required: r.kind === 'scale' || r.kind === 'yesno', ...(r.unit ? { unit: r.unit } : {}) })
}
const open = ref(false)
const busy = ref(false)
const deleting = ref(false)
const form = reactive<{ id?: string, name: string, questions: CheckQuestion[] }>({ name: '', questions: [] })
const KINDS = ['scale', 'number', 'text', 'yesno', 'weight', 'photos'] as const
const question = (): CheckQuestion => ({ id: newId(), label: '', kind: 'scale', required: true })
function start(template?: Template) {
  Object.assign(form, { id: template?.id, name: template?.name ?? '', questions: template ? JSON.parse(JSON.stringify(template.questions)) : [question()] })
  open.value = true
}
const move = (i: number, by: 1 | -1) => { form.questions.splice(i + by, 0, ...form.questions.splice(i, 1)) }
async function save() {
  busy.value = true
  const body = { name: form.name, questions: form.questions }
  if (await attempt(() => $fetch(form.id ? `/api/v1/check-templates/${form.id}` as string : '/api/v1/check-templates', { method: form.id ? 'PUT' : 'POST', body }))) {
    open.value = false
    await refresh()
  }
  busy.value = false
}
async function remove() {
  if (await attempt(() => $fetch(`/api/v1/check-templates/${form.id}` as string, { method: 'DELETE' }))) { open.value = false; await refresh() }
}
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-12 max-w-5xl">
    <PageHead :title="t('nav.checks')"><UButton icon="i-lucide-plus" @click="start()">{{ t('checks.add') }}</UButton></PageHead>
    <section v-for="g in groups" :key="g.id" class="mb-9">
      <h2 class="mb-1 text-lg font-semibold text-highlighted">{{ t(`checks.group.${g.id}`) }}</h2>
      <NuxtLink v-for="c in g.list" :key="c.id" :to="`/clienti/${c.clientId}?vista=check`" class="group flex items-center gap-3 min-h-14 py-2 -mx-3 px-3 rounded-xl hover:bg-muted transition-colors duration-100">
        <PersonBadge :id="c.clientId" :name="c.client" />
        <span class="min-w-0 flex-1"><span class="block font-medium text-highlighted truncate">{{ c.client }}</span><span class="block text-sm text-muted truncate">{{ c.name }}, {{ c.submittedAt ? relative(c.submittedAt) : t('client.due', { when: relative(c.dueOn) }).toLowerCase() }}</span></span>
        <span v-if="words(c)" class="hidden md:block flex-1 min-w-0 truncate text-toned">“{{ words(c) }}”</span>
        <span v-if="g.id === 'unread'" class="text-sm font-semibold text-(--selected-text) group-hover:underline underline-offset-4">{{ t('today.reply') }}</span>
      </NuxtLink>
    </section>
    <h2 class="text-lg font-semibold text-highlighted">{{ t('checks.templates') }}</h2>
    <p class="text-muted max-w-prose mb-3">{{ t('checks.text') }}</p>
    <PageState :pending="status === 'pending'" :error="error" :has-data="data.length > 0 || status === 'success'" @retry="refresh()">
      <EmptyState v-if="!data.length" :title="t('checks.emptyTitle')" :text="t('checks.emptyText')" />
      <ul v-else>
        <li v-for="c in data" :key="c.id" class="border-b border-default">
          <button type="button" class="w-full flex items-center gap-3 text-left py-3 hover:bg-muted transition-colors duration-100" @click="start(c)">
            <span :data-tone="toneOf(c.id)" class="tone-button text-white size-9 shrink-0 rounded-xl grid place-items-center"><UIcon name="i-lucide-clipboard-check" class="size-5" /></span>
            <span class="min-w-0 flex-1"><span class="block font-semibold text-highlighted">{{ c.name }}</span><span class="block text-sm text-muted truncate">{{ c.questions.map(q => q.label).join(' · ') }}</span></span>
            <span class="num text-sm text-muted shrink-0">{{ t('checks.count', { n: c.questions.length }, c.questions.length) }}</span>
          </button>
        </li>
      </ul>
    </PageState>
    <section class="mt-10">
      <h2 class="text-lg font-semibold text-highlighted">{{ t('checks.sets') }}</h2>
      <p class="text-muted max-w-prose mb-3">{{ t('checks.setsText') }}</p>
      <ul class="grid sm:grid-cols-2 gap-x-10">
        <li v-for="(keys, id) in SETS" :key="id" class="border-b border-default"><button type="button" class="group w-full flex items-center gap-3 py-3 text-left" @click="startSet(id)"><span class="flex-1 min-w-0"><span class="block font-semibold text-highlighted">{{ t(`checks.set.${id}.name`) }}</span><span class="block text-sm text-muted">{{ t(`checks.set.${id}.text`) }}, {{ t('checks.count', { n: keys.length }, keys.length).toLowerCase() }}</span></span><UIcon name="i-lucide-plus" class="size-5 text-(--selected-text)" /></button></li>
      </ul>
    </section>
    <USlideover v-model:open="open" side="right" :title="t(form.id ? 'checks.edit' : 'checks.add')" :description="t('checks.formText')" :ui="{ content: 'max-w-xl' }">
      <template #body>
        <form id="check" class="space-y-6" @submit.prevent="save">
          <UFormField :label="t('checks.name')"><UInput v-model="form.name" class="w-full" required maxlength="80" /></UFormField>
          <ol class="space-y-5">
            <li v-for="(q, i) in form.questions" :key="q.id" class="border-t border-default pt-4 space-y-2">
              <UFormField :label="t('checks.question', { n: i + 1 })"><UInput v-model="q.label" class="w-full" required maxlength="200" /></UFormField>
              <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
                <USelect v-model="q.kind" :items="KINDS.map(k => ({ value: k, label: t(`checks.kind.${k}`) }))" :aria-label="t('checks.kindLabel')" class="w-44" />
                <UInput v-if="q.kind === 'number'" v-model="q.unit" :aria-label="t('checks.unit')" :placeholder="t('checks.unit')" class="w-28" maxlength="12" />
                <USwitch v-model="q.required" :label="t('checks.required')" />
                <div class="ml-auto flex">
                  <UButton variant="ghost" color="neutral" icon="i-lucide-arrow-up" :disabled="i === 0" :aria-label="t('action.moveUp')" @click="move(i, -1)" />
                  <UButton variant="ghost" color="neutral" icon="i-lucide-arrow-down" :disabled="i === form.questions.length - 1" :aria-label="t('action.moveDown')" @click="move(i, 1)" />
                  <UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" :disabled="form.questions.length === 1" :aria-label="t('checks.removeQuestion')" @click="form.questions.splice(i, 1)" />
                </div>
              </div>
            </li>
          </ol>
          <UButton variant="soft" icon="i-lucide-plus" :disabled="form.questions.length >= 30" @click="form.questions.push(question())">{{ t('checks.addQuestion') }}</UButton>
          <fieldset v-if="ready.length && form.questions.length < 30">
            <legend class="mb-2 font-medium text-highlighted">{{ t('checks.readyTitle') }}</legend>
            <div class="flex flex-wrap gap-2"><button v-for="r in ready" :key="r.key" type="button" class="min-h-9 px-3 rounded-full bg-muted text-sm font-medium text-toned hover:bg-(--selected) hover:text-(--selected-text) transition-colors duration-100" @click="addReady(r)">{{ t(`checks.ready.${r.key}.short`) }}</button></div>
          </fieldset>
        </form>
      </template>
      <template #footer>
        <UButton type="submit" form="check" :loading="busy">{{ t('action.save') }}</UButton>
        <UButton v-if="form.id" variant="ghost" color="error" @click="deleting = true">{{ t('checks.delete') }}</UButton>
      </template>
    </USlideover>
    <ConfirmDialog v-model:open="deleting" :title="t('checks.deleteTitle', { name: form.name })" :text="t('checks.deleteText')" :action="t('checks.delete')" @confirm="remove" />
  </div>
</template>
