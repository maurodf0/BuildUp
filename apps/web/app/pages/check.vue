<script setup lang="ts">
import { newId } from '@buildup/shared'
import type { CheckQuestion } from '@buildup/shared'

interface Template { id: string, name: string, questions: CheckQuestion[] }
const { t } = useI18n()
const { attempt } = useErrors()
const { data, error, status, refresh } = useFetch<Template[]>('/api/v1/check-templates', { key: 'check-templates', default: () => [] })
const open = ref(false)
const busy = ref(false)
const deleting = ref(false)
const form = reactive<{ id?: string, name: string, questions: CheckQuestion[] }>({ name: '', questions: [] })
const KINDS = ['scale', 'text', 'yesno', 'weight', 'photos'] as const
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
    <p class="text-muted max-w-prose mb-4">{{ t('checks.text') }}</p>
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
    <USlideover v-model:open="open" side="right" :title="t(form.id ? 'checks.edit' : 'checks.add')" :description="t('checks.formText')" :ui="{ content: 'max-w-xl' }">
      <template #body>
        <form id="check" class="space-y-6" @submit.prevent="save">
          <UFormField :label="t('checks.name')"><UInput v-model="form.name" class="w-full" required maxlength="80" /></UFormField>
          <ol class="space-y-5">
            <li v-for="(q, i) in form.questions" :key="q.id" class="border-t border-default pt-4 space-y-2">
              <UFormField :label="t('checks.question', { n: i + 1 })"><UInput v-model="q.label" class="w-full" required maxlength="200" /></UFormField>
              <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
                <USelect v-model="q.kind" :items="KINDS.map(k => ({ value: k, label: t(`checks.kind.${k}`) }))" :aria-label="t('checks.kindLabel')" class="w-44" />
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
