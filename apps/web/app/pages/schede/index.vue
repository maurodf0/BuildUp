<script setup lang="ts">
import type { Day } from '@buildup/shared'

interface Template { id: string, name: string, updatedAt: string, days: number, outline: Pick<Day, 'id' | 'name' | 'blocks'>[] }
const { t } = useI18n()
const route = useRoute()
const { relative } = useWhen()
const { attempt } = useErrors()
const { data, error, status, refresh } = useFetch<Template[]>('/api/v1/programs', { key: 'templates', default: () => [] })
const full = (d: Template['outline'][number]) => Object.fromEntries(d.blocks.flatMap(b => b.slots).map(s => [s.id, s.sets]))
const creating = ref(false)
watch(() => route.query.nuovo, (v) => { if (v) { creating.value = true; void navigateTo({ query: {} }, { replace: true }) } }, { immediate: true })
const assigning = ref<Template>()
const applying = ref<Template>()
const deleting = ref<Template>()
const remove = (id: string) => attempt(async () => { await $fetch(`/api/v1/programs/${id}` as string, { method: 'DELETE' }); await refresh() })
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-12 max-w-7xl">
    <PageHead :title="t('nav.templates')"><UButton variant="soft" icon="i-lucide-clipboard-paste" to="/schede/incolla">{{ t('paste.title') }}</UButton><UButton class="md:hidden" variant="soft" icon="i-lucide-dumbbell" to="/esercizi">{{ t('nav.exercises') }}</UButton><UButton icon="i-lucide-plus" @click="creating = true">{{ t('templates.add') }}</UButton></PageHead>
    <p class="text-muted max-w-prose mb-4">{{ t('templates.text') }}</p>
    <PageState :pending="status === 'pending'" :error="error" :has-data="data.length > 0 || status === 'success'" @retry="refresh()">
      <EmptyState v-if="!data.length" :title="t('templates.emptyTitle')" :text="t('templates.emptyText')" />
      <ul v-else>
        <li v-for="p in data" :key="p.id" class="relative flex flex-wrap items-center gap-x-6 gap-y-4 border-t border-default -mx-3 px-3 py-5 hover:bg-muted transition-colors duration-100">
          <NuxtLink :to="`/schede/${p.id}`" class="min-w-56 flex-1 after:absolute after:inset-0">
            <span class="block text-lg font-semibold text-highlighted text-balance">{{ p.name }}</span>
            <span class="block text-sm text-muted num">{{ t('templates.days', { n: p.days }, p.days) }} · {{ t('templates.updated', { when: relative(p.updatedAt) }) }}</span>
          </NuxtLink>
          <ol class="flex gap-5 max-sm:order-last max-sm:w-full" aria-hidden="true">
            <li v-for="(d, i) in p.outline.slice(0, 5)" :key="d.id" :data-tone="i % 5" class="flex flex-col gap-2 w-28 max-sm:flex-1 max-sm:w-auto min-w-0"><span class="min-h-9 flex items-end hyphens-auto text-sm leading-tight text-toned">{{ d.name }}</span><WorkoutStack :day="d" :done="full(d)" small class="text-(--ui-primary)" /></li>
          </ol>
          <span class="flex items-center gap-1 sm:ml-auto">
            <UButton variant="ghost" color="neutral" icon="i-lucide-users" class="relative z-10" :aria-label="t('apply.open', { name: p.name })" @click="applying = p"><span class="max-sm:hidden">{{ t('apply.short') }}</span></UButton>
            <UButton variant="soft" class="relative z-10" @click="assigning = p">{{ t('templates.assignAction') }}</UButton>
            <UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" class="relative z-10" :aria-label="t('templates.delete', { name: p.name })" @click="deleting = p" />
          </span>
        </li>
      </ul>
    </PageState>
    <NewProgramDialog v-model:open="creating" />
    <NewProgramDialog v-if="assigning" :key="assigning.id" :open="true" :source="assigning" @update:open="assigning = undefined" />
    <ApplyDialog v-if="applying" :key="applying.id" :open="true" :source="applying" @update:open="applying = undefined" />
    <ConfirmDialog v-if="deleting" :open="true" :title="t('templates.deleteTitle', { name: deleting.name })" :text="t('templates.deleteText')" :action="t('templates.deleteAction')" @confirm="remove(deleting.id)" @update:open="deleting = undefined" />
  </div>
</template>
