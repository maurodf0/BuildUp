<script setup lang="ts">
/** Da qui parte ogni scheda: vuota, da un modello o dalla scheda precedente del cliente. */
const props = defineProps<{ client?: { id: string, name: string }, previous?: { id: string, name: string }[], source?: { id: string, name: string } }>()
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const { attempt } = useErrors()
const { data: templates, execute } = useFetch<{ id: string, name: string, days: number }[]>('/api/v1/programs', { key: 'templates', immediate: false, default: () => [] })
const { data: clients, execute: loadClients } = useFetch<{ id: string, name: string, archived: boolean }[]>('/api/v1/clients', { key: 'clients', immediate: false, default: () => [] })
watch(open, v => v && (props.source ? loadClients() : execute()), { immediate: true })
const busy = ref('')
async function create(copyOf: { id: string, name: string } | undefined, clientId = props.client?.id ?? null) {
  busy.value = copyOf?.id ?? 'empty'
  await attempt(async () => {
    const { id } = await $fetch<{ id: string }>('/api/v1/programs', { method: 'POST', body: { name: copyOf?.name ?? t('templates.untitled'), clientId, copyOf: copyOf?.id } })
    open.value = false
    await navigateTo(`/schede/${id}`)
  })
  busy.value = ''
}
const row = 'w-full flex items-center gap-3 min-h-12 px-3 -mx-3 rounded-xl text-left hover:bg-muted transition-colors duration-100 disabled:opacity-60'
</script>

<template>
  <UModal v-model:open="open" :title="source ? t('templates.assign', { name: source.name }) : client ? t('templates.newFor', { name: client.name }) : t('templates.add')" :description="t(source ? 'templates.assignText' : 'templates.newText')">
    <template #body>
      <div v-if="source" class="px-3">
        <button v-for="c in clients.filter(x => !x.archived)" :key="c.id" type="button" :class="row" :disabled="!!busy" @click="create(source, c.id)">
          <PersonBadge :id="c.id" :name="c.name" /><span class="font-medium text-highlighted">{{ c.name }}</span>
        </button>
        <p v-if="!clients.length" class="text-muted">{{ t('templates.noClients') }}</p>
      </div>
      <div v-else class="px-3">
        <button type="button" :class="row" :disabled="!!busy" @click="create(undefined)"><UIcon name="i-lucide-plus" class="size-5 text-(--selected-text)" /><span class="font-medium text-highlighted">{{ t('templates.empty') }}</span></button>
        <NuxtLink :to="{ path: '/schede/incolla', query: client ? { cliente: client.id } : {} }" :class="row" @click="open = false"><UIcon name="i-lucide-clipboard-paste" class="size-5 text-(--selected-text)" /><span><span class="block font-medium text-highlighted">{{ t('paste.title') }}</span><span class="block text-sm text-muted">{{ t('paste.short') }}</span></span></NuxtLink>
        <template v-if="previous?.length">
          <h3 class="mt-4 mb-1 text-sm font-medium text-muted">{{ t('templates.previous') }}</h3>
          <button v-for="p in previous" :key="p.id" type="button" :class="row" :disabled="!!busy" @click="create(p)"><UIcon name="i-lucide-history" class="size-5 text-muted" /><span class="font-medium text-highlighted">{{ p.name }}</span></button>
        </template>
        <template v-if="templates.length">
          <h3 class="mt-4 mb-1 text-sm font-medium text-muted">{{ t('nav.templates') }}</h3>
          <button v-for="p in templates" :key="p.id" type="button" :class="row" :disabled="!!busy" @click="create(p)">
            <UIcon name="i-lucide-rows-3" class="size-5 text-muted" /><span class="font-medium text-highlighted flex-1">{{ p.name }}</span><span class="text-sm text-muted num">{{ t('templates.days', { n: p.days }, p.days) }}</span>
          </button>
        </template>
      </div>
    </template>
  </UModal>
</template>
