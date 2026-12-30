<script setup lang="ts">
interface Template { id: string, name: string, updatedAt: string, days: number }
const { t } = useI18n()
const route = useRoute()
const { relative } = useWhen()
const { attempt } = useErrors()
const { data, error, status, refresh } = useFetch<Template[]>('/api/v1/programs', { key: 'templates', default: () => [] })
const creating = ref(false)
watch(() => route.query.nuovo, (v) => { if (v) { creating.value = true; void navigateTo({ query: {} }, { replace: true }) } }, { immediate: true })
const assigning = ref<Template>()
const applying = ref<Template>()
const deleting = ref<Template>()
const remove = (id: string) => attempt(async () => { await $fetch(`/api/v1/programs/${id}` as string, { method: 'DELETE' }); await refresh() })
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-12 max-w-5xl">
    <PageHead :title="t('nav.templates')"><UButton variant="soft" icon="i-lucide-clipboard-paste" to="/schede/incolla">{{ t('paste.title') }}</UButton><UButton class="md:hidden" variant="soft" icon="i-lucide-dumbbell" to="/esercizi">{{ t('nav.exercises') }}</UButton><UButton icon="i-lucide-plus" @click="creating = true">{{ t('templates.add') }}</UButton></PageHead>
    <p class="text-muted max-w-prose mb-4">{{ t('templates.text') }}</p>
    <PageState :pending="status === 'pending'" :error="error" :has-data="data.length > 0 || status === 'success'" @retry="refresh()">
      <EmptyState v-if="!data.length" :title="t('templates.emptyTitle')" :text="t('templates.emptyText')" />
      <ul v-else>
        <li v-for="p in data" :key="p.id" class="relative flex items-center gap-3 border-b border-default py-3 hover:bg-muted transition-colors duration-100">
          <span :data-tone="toneOf(p.id)" class="tone-button text-white size-9 shrink-0 rounded-xl grid place-items-center"><UIcon name="i-lucide-rows-3" class="size-5" /></span>
          <NuxtLink :to="`/schede/${p.id}`" class="min-w-0 flex-1 after:absolute after:inset-0">
            <span class="block font-semibold text-highlighted truncate">{{ p.name }}</span>
            <span class="block text-sm text-muted num">{{ t('templates.days', { n: p.days }, p.days) }} · {{ t('templates.updated', { when: relative(p.updatedAt) }) }}</span>
          </NuxtLink>
          <UButton variant="ghost" color="neutral" icon="i-lucide-users" class="relative z-10" :aria-label="t('apply.open', { name: p.name })" @click="applying = p"><span class="max-sm:hidden">{{ t('apply.short') }}</span></UButton>
          <UButton variant="soft" class="relative z-10" @click="assigning = p">{{ t('templates.assignAction') }}</UButton>
          <UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" class="relative z-10" :aria-label="t('templates.delete', { name: p.name })" @click="deleting = p" />
        </li>
      </ul>
    </PageState>
    <NewProgramDialog v-model:open="creating" />
    <NewProgramDialog v-if="assigning" :key="assigning.id" :open="true" :source="assigning" @update:open="assigning = undefined" />
    <ApplyDialog v-if="applying" :key="applying.id" :open="true" :source="applying" @update:open="applying = undefined" />
    <ConfirmDialog v-if="deleting" :open="true" :title="t('templates.deleteTitle', { name: deleting.name })" :text="t('templates.deleteText')" :action="t('templates.deleteAction')" @confirm="remove(deleting.id)" @update:open="deleting = undefined" />
  </div>
</template>
