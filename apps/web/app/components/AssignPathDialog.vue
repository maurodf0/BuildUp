<script setup lang="ts">
import { pathEnd } from '@buildup/shared'

/** Un percorso a più clienti, oppure a un solo cliente scegliendo il percorso. */
const props = defineProps<{ path?: { id: string, name: string, weeks: number }, client?: { id: string, name: string } }>()
const emit = defineEmits<{ done: [] }>()
const open = defineModel<boolean>('open', { required: true })
const { t, te } = useI18n()
const { message } = useErrors()
const { date } = useWhen()
const toast = useToast()
const { data: clients } = useFetch<{ id: string, name: string, archived: boolean }[]>('/api/v1/clients', { key: 'clients', immediate: !props.client, default: () => [] })
const { data: paths, status } = useFetch<{ id: string, name: string, weeks: number }[]>('/api/v1/paths', { key: 'paths', immediate: !props.path, default: () => [] })
const pathId = ref(props.path?.id ?? '')
watch(paths, (list) => { pathId.value ||= list[0]?.id ?? '' }, { immediate: true })
const weeks = computed(() => props.path?.weeks ?? paths.value.find(p => p.id === pathId.value)?.weeks ?? 1)
const picked = ref(new Set<string>(props.client ? [props.client.id] : []))
const toggle = (id: string) => { const next = new Set(picked.value); if (!next.delete(id)) next.add(id); picked.value = next }
const monday = () => { const d = new Date(); d.setDate(d.getDate() + (8 - d.getDay()) % 7); return isoDay(d) }
const startsOn = ref(monday())
const renew = ref(true)
const busy = ref(false)
const problem = ref('')
async function assign() {
  busy.value = true
  problem.value = ''
  try {
    const n = picked.value.size
    await $fetch(`/api/v1/paths/${pathId.value}/assign` as string, { method: 'POST', body: { clientIds: [...picked.value], startsOn: startsOn.value, renew: renew.value } })
    toast.add({ title: props.client ? t('path.assignedTo', { name: props.client.name }) : t('path.assigned', { n }, n), icon: 'i-lucide-circle-check' })
    clearNuxtData('today')
    emit('done')
    open.value = false
  }
  catch (e) {
    const { statusMessage, data } = (e as { data?: { statusMessage?: string, data?: { fields?: string[] } } }).data ?? {}
    const names = data?.fields ?? []
    problem.value = statusMessage === 'path_incomplete' ? te(`path.problem.${names[0] ?? 'empty'}`) ? t(`path.problem.${names[0] ?? 'empty'}`) : t('path.problem.programs', { names: names.join(', ') }) : message(e)
  }
  busy.value = false
}
</script>

<template>
  <UModal v-model:open="open" :title="client ? t('path.assignTo', { name: client.name }) : t('path.assign', { name: path!.name })" :description="t('path.assignText')">
    <template #body>
      <EmptyState v-if="client && status === 'success' && !paths.length" class="!py-0" :title="t('path.emptyTitle')" :text="t('path.emptyText')"><UButton to="/percorsi">{{ t('path.add') }}</UButton></EmptyState>
      <form v-else id="assign-path" class="space-y-5" @submit.prevent="assign">
        <UFormField v-if="client" :label="t('path.one')"><USelect v-model="pathId" :items="paths.map(p => ({ value: p.id, label: p.name }))" class="w-full" /></UFormField>
        <fieldset v-else>
          <legend class="font-medium text-highlighted">{{ t('path.who') }}</legend>
          <p v-if="!clients.length" class="text-muted">{{ t('templates.noClients') }}</p>
          <ul class="mt-1 max-h-64 overflow-y-auto -mx-2 px-2"><li v-for="c in clients.filter(x => !x.archived)" :key="c.id" class="border-b border-default last:border-0"><UCheckbox :model-value="picked.has(c.id)" :label="c.name" class="py-2.5" @update:model-value="toggle(c.id)" /></li></ul>
        </fieldset>
        <UFormField :label="t('path.startsOn')" :help="startsOn ? t('path.ends', { date: date(`${pathEnd(startsOn, weeks)}T12:00`) }) : undefined"><UInput v-model="startsOn" type="date" required class="w-full max-w-52" /></UFormField>
        <USwitch v-model="renew" :label="t('path.renew')" :description="t('path.renewText')" />
        <p class="text-sm text-muted text-pretty">{{ t('path.replaces') }}</p>
        <p v-if="problem" role="alert" class="flex gap-2 font-medium text-error"><UIcon name="i-lucide-triangle-alert" class="mt-0.5 size-5 shrink-0" />{{ problem }}</p>
      </form>
    </template>
    <template #footer><UButton variant="ghost" color="neutral" @click="open = false">{{ t('action.cancel') }}</UButton><UButton type="submit" form="assign-path" :loading="busy" :disabled="!picked.size || !pathId || !startsOn">{{ client ? t('path.assignAction') : t('path.assignCount', { n: picked.size }, picked.size) }}</UButton></template>
  </UModal>
</template>
