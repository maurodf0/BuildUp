<script setup lang="ts">
import type { PathInput } from '@buildup/shared'

type Row = PathInput & { id: string, updatedAt: string, active: number }
const { t } = useI18n()
const { relative } = useWhen()
const { attempt } = useErrors()
const { data, error, status, refresh } = useFetch<Row[]>('/api/v1/paths', { key: 'paths-page', default: () => [] })
const { data: templates } = useFetch<{ id: string, name: string }[]>('/api/v1/programs', { key: 'templates', default: () => [] })
const nameOf = (id: string) => templates.value.find(x => x.id === id)?.name ?? t('path.deleted')
const inside = (p: Row) => [
  ...p.content.programs.map(x => t('path.startsIn', { n: x.week, name: nameOf(x.templateId) })),
  ...p.content.checks.length ? [t('path.checksCount', { n: p.content.checks.length }, p.content.checks.length)] : [],
]
const assigning = ref<Row>()
const deleting = ref<Row>()
const busy = ref(false)
async function create() {
  busy.value = true
  await attempt(async () => {
    const { id } = await $fetch<{ id: string }>('/api/v1/paths', { method: 'POST', body: { name: t('path.untitled'), weeks: 12, content: {} } })
    await navigateTo(`/percorsi/${id}`)
  })
  busy.value = false
}
const remove = (id: string) => attempt(async () => { await $fetch(`/api/v1/paths/${id}` as string, { method: 'DELETE' }); await refresh() })
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-12 max-w-7xl">
    <PageHead :title="t('path.title')"><UButton icon="i-lucide-plus" :loading="busy" @click="create">{{ t('path.add') }}</UButton></PageHead>
    <TemplateTabs />
    <p class="text-muted max-w-prose mb-4">{{ t('path.text') }}</p>
    <PageState :pending="status === 'pending'" :error="error" :has-data="status === 'success'" @retry="refresh()">
      <EmptyState v-if="!data.length" :title="t('path.emptyTitle')" :text="t('path.emptyText')" />
      <ul v-else>
        <li v-for="p in data" :key="p.id" class="relative flex flex-wrap items-start gap-x-6 gap-y-3 border-t border-default -mx-3 px-3 py-5 hover:bg-muted transition-colors duration-100">
          <NuxtLink :to="`/percorsi/${p.id}`" class="min-w-56 flex-1 after:absolute after:inset-0">
            <span class="block text-lg font-semibold text-highlighted">{{ p.name }}</span>
            <span class="num block text-sm text-muted">{{ [t('phases.weeks', { n: p.weeks }, p.weeks), t('path.active', { n: p.active }, p.active), t('templates.updated', { when: relative(p.updatedAt) })].join(' · ') }}</span>
            <span class="num mt-1 block first-letter:uppercase text-toned text-pretty max-w-prose">{{ inside(p).join(', ') || t('path.blank') }}</span>
          </NuxtLink>
          <span class="flex items-center gap-1 sm:ml-auto"><UButton variant="soft" class="relative z-10" @click="assigning = p">{{ t('templates.assignAction') }}</UButton><UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" class="relative z-10" :aria-label="t('templates.delete', { name: p.name })" @click="deleting = p" /></span>
        </li>
      </ul>
    </PageState>
    <AssignPathDialog v-if="assigning" :key="assigning.id" :open="true" :path="assigning" @done="refresh()" @update:open="assigning = undefined" />
    <ConfirmDialog v-if="deleting" :open="true" :title="t('templates.deleteTitle', { name: deleting.name })" :text="t('path.deleteText')" :action="t('path.delete')" @confirm="remove(deleting.id)" @update:open="deleting = undefined" />
  </div>
</template>
