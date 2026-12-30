<script setup lang="ts">
const props = defineProps<{ groupId: string, members: string[] }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { data, error, status, refresh } = useFetch<{ id: string, name: string, archived: boolean, tags: string[] }[]>('/api/v1/clients', { key: 'clients', default: () => [] })
const picked = ref(new Set(props.members))
const query = ref('')
const rows = computed(() => data.value.filter(c => !c.archived && `${c.name} ${c.tags.join(' ')}`.toLowerCase().includes(query.value.trim().toLowerCase())))
const toggle = (id: string) => { const next = new Set(picked.value); if (!next.delete(id)) next.add(id); picked.value = next }
const busy = ref(false)
async function save() {
  busy.value = true
  const known = new Set(data.value.map(c => c.id))
  if (await attempt(() => $fetch(`/api/v1/groups/${props.groupId}/members` as string, { method: 'PUT', body: { clientIds: [...picked.value].filter(id => known.has(id)) } }))) {
    open.value = false
    emit('saved')
  }
  busy.value = false
}
</script>

<template>
  <UModal v-model:open="open" :title="t('groups.choose')" :description="t('groups.chooseText')">
    <template #body>
      <PageState :pending="status === 'pending'" :error="error" :has-data="data.length > 0 || status === 'success'" @retry="refresh()">
        <p v-if="!data.length" class="text-muted">{{ t('templates.noClients') }}</p>
        <template v-else>
          <UInput v-model="query" type="search" icon="i-lucide-search" :placeholder="t('clients.search')" :aria-label="t('clients.search')" class="w-full mb-3" />
          <ul class="max-h-80 overflow-y-auto -mx-2 px-2"><li v-for="c in rows" :key="c.id" class="border-b border-default last:border-0"><UCheckbox :model-value="picked.has(c.id)" :label="c.name" class="py-3" @update:model-value="toggle(c.id)" /></li></ul>
        </template>
      </PageState>
    </template>
    <template #footer><UButton variant="ghost" color="neutral" @click="open = false">{{ t('action.cancel') }}</UButton><UButton :loading="busy" @click="save">{{ t('groups.savePeople', { n: picked.size }, picked.size) }}</UButton></template>
  </UModal>
</template>
