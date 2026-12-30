<script setup lang="ts">
const { t } = useI18n()
const { message } = useErrors()
const { longDate, time } = useWhen()
const { data, error, status, refresh } = useFetch<GroupRow[]>('/api/v1/groups', { key: 'groups', default: () => [] })
const creating = ref(false)
const name = ref('')
const failure = ref('')
const busy = ref(false)
async function create() {
  busy.value = true
  failure.value = ''
  try {
    const { id } = await $fetch<{ id: string }>('/api/v1/groups', { method: 'POST', body: { name: name.value } })
    creating.value = false
    await navigateTo(`/gruppi/${id}`)
  }
  catch (e) { failure.value = message(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-12 max-w-7xl">
    <PageHead :title="t('nav.groups')"><UButton icon="i-lucide-plus" @click="creating = true">{{ t('groups.add') }}</UButton></PageHead>
    <PeopleTabs />
    <PageState :pending="status === 'pending'" :error="error" :has-data="data.length > 0 || status === 'success'" @retry="refresh()">
      <EmptyState v-if="!data.length" :title="t('groups.emptyTitle')" :text="t('groups.emptyText')"><UButton icon="i-lucide-plus" @click="creating = true">{{ t('groups.add') }}</UButton></EmptyState>
      <ul v-else>
        <li v-for="g in data" :key="g.id" :data-tone="toneOf(g.id)" class="border-t border-default first:border-0">
          <NuxtLink :to="`/gruppi/${g.id}`" class="grid gap-x-8 gap-y-1 py-4 px-3 -mx-3 rounded-xl hover:bg-muted transition-colors duration-100 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1.4fr)_10rem] md:items-center">
            <span class="min-w-0">
              <span class="block text-lg font-semibold text-highlighted">{{ g.name }}</span>
              <span class="num block text-muted truncate">{{ g.members.length ? `${t('groups.count', { n: g.members.length }, g.members.length)}: ${g.members.map(m => m.name.split(' ')[0]).join(', ')}` : t('groups.nobody') }}</span>
            </span>
            <span class="num text-toned"><span v-if="g.next" class="first-letter:uppercase inline-block">{{ longDate(g.next.startsAt) }}, {{ time(g.next.startsAt) }}</span><template v-else>{{ t('groups.noNext') }}</template></span>
            <span v-if="g.marked" class="num"><MeterBar :value="g.present" :total="g.marked" class="text-(--ui-primary)" /><span class="mt-1 block text-sm text-toned">{{ t('groups.share', { n: Math.round(g.present / g.marked * 100) }) }}</span></span>
          </NuxtLink>
        </li>
      </ul>
    </PageState>
    <UModal v-model:open="creating" :title="t('groups.add')" :description="t('groups.addText')">
      <template #body>
        <form id="new-group" @submit.prevent="create"><UFormField :label="t('groups.name')" :error="failure || undefined"><UInput v-model="name" class="w-full" required maxlength="80" autofocus :placeholder="t('groups.namePlaceholder')" /></UFormField></form>
      </template>
      <template #footer><UButton variant="ghost" color="neutral" @click="creating = false">{{ t('action.cancel') }}</UButton><UButton type="submit" form="new-group" :loading="busy">{{ t('groups.create') }}</UButton></template>
    </UModal>
  </div>
</template>
