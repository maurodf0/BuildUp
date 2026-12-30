<script setup lang="ts">
/** Un modello, più clienti. Chi ha già la scheda nata da qui è preselezionato. */
const props = defineProps<{ source: { id: string, name: string }, only?: string[] }>()
const emit = defineEmits<{ done: [] }>()
const open = defineModel<boolean>('open', { required: true })
interface Row { id: string, name: string, tags: string[], program: { id: string, name: string, updatedAt: string, pending: boolean } | null }
const { t } = useI18n()
const { attempt } = useErrors()
const { relative } = useWhen()
const toast = useToast()
const { data, error, status, refresh } = useFetch<Row[]>(`/api/v1/programs/${props.source.id}/clients` as string, { key: `apply-${props.source.id}`, getCachedData: () => undefined, default: () => [], transform: list => props.only ? list.filter(c => props.only!.includes(c.id)) : list })
const picked = ref(new Set<string>())
watch(data, (d) => { picked.value = new Set(d.filter(c => props.only || c.program).map(c => c.id)) }, { immediate: true })
const publish = ref(true)
const keepLoads = ref(true)
const busy = ref(false)
const toggle = (id: string) => { const next = new Set(picked.value); if (!next.delete(id)) next.add(id); picked.value = next }
const all = computed(() => data.value.length > 0 && picked.value.size === data.value.length)
const pending = computed(() => data.value.filter(c => picked.value.has(c.id) && c.program?.pending))
async function apply() {
  busy.value = true
  const n = picked.value.size
  if (await attempt(() => $fetch(`/api/v1/programs/${props.source.id}/apply` as string, { method: 'POST', body: { clientIds: [...picked.value], publish: publish.value, keepLoads: keepLoads.value } }))) {
    toast.add({ title: t(publish.value ? 'apply.published' : 'apply.done', { n }, n), icon: 'i-lucide-circle-check' })
    emit('done')
    open.value = false
  }
  busy.value = false
}
</script>

<template>
  <UModal v-model:open="open" :title="t('apply.title', { name: source.name })" :description="t('apply.text')">
    <template #body>
      <PageState :pending="status === 'pending'" :error="error" :has-data="status === 'success'" @retry="refresh()">
        <p v-if="!data.length" class="text-muted">{{ t('templates.noClients') }}</p>
        <template v-else>
          <UButton variant="ghost" size="sm" class="-ml-2" @click="picked = new Set(all ? [] : data.map(c => c.id))">{{ t(all ? 'apply.none' : 'apply.all') }}</UButton>
          <ul class="max-h-72 overflow-y-auto -mx-2 px-2"><li v-for="c in data" :key="c.id" class="border-b border-default last:border-0"><UCheckbox :model-value="picked.has(c.id)" :label="c.name" :description="c.program ? t(c.program.pending ? 'apply.pending' : 'apply.has', { when: relative(c.program.updatedAt) }) : t('apply.new')" class="py-2.5" @update:model-value="toggle(c.id)" /></li></ul>
          <div class="mt-5 space-y-3"><USwitch v-model="keepLoads" :label="t('apply.keepLoads')" :description="t('apply.keepLoadsText')" /><USwitch v-model="publish" :label="t('apply.publish')" :description="t('apply.publishText')" /></div>
          <p v-if="pending.length" role="status" class="mt-4 flex gap-2 font-medium text-highlighted"><UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-5 shrink-0" />{{ t('apply.warning', { names: pending.map(c => c.name).join(', ') }) }}</p>
        </template>
      </PageState>
    </template>
    <template #footer><UButton variant="ghost" color="neutral" @click="open = false">{{ t('action.cancel') }}</UButton><UButton :disabled="!picked.size" :loading="busy" @click="apply">{{ t('apply.action', { n: picked.size }, picked.size) }}</UButton></template>
  </UModal>
</template>
