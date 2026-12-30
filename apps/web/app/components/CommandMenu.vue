<script setup lang="ts">
const open = defineModel<boolean>('open', { required: true })
const { t } = useI18n()
const { me } = useMe()
const { data: clients, execute } = useFetch<{ id: string, name: string, goal: string, archived: boolean }[]>('/api/v1/clients', { key: 'clients', immediate: false, default: () => [] })
const { data: templates, execute: loadTemplates } = useFetch<{ id: string, name: string }[]>('/api/v1/programs', { key: 'templates', immediate: false, default: () => [] })
watch(open, v => v && (execute(), loadTemplates()))
const go = (to: string) => () => { open.value = false; void navigateTo(to) }
const groups = computed(() => [
  { id: 'actions', label: t('command.actions'), items: [
    { label: t('clients.add'), icon: 'i-lucide-user-round-plus', onSelect: go('/clienti?nuovo=1') },
    { label: t('templates.add'), icon: 'i-lucide-plus', onSelect: go('/schede?nuovo=1') },
    { label: t('paste.title'), icon: 'i-lucide-clipboard-paste', onSelect: go('/schede/incolla') },
    { label: t('groups.add'), icon: 'i-lucide-users-round', onSelect: go('/gruppi') },
    ...(me.value?.coach?.role === 'coach' ? [] : ['richieste', 'pagina', 'marchio', 'numeri'] as const).map(v => ({ label: `${t('nav.growth')}: ${t(`growth.tab.${v}`)}`, icon: 'i-lucide-sprout', onSelect: go(`/crescita?vista=${v}`) })),
    { label: t('exercises.add'), icon: 'i-lucide-dumbbell', onSelect: go('/esercizi?nuovo=1') },
  ] },
  { id: 'clients', label: t('nav.clients'), items: clients.value.filter(c => !c.archived).map(c => ({ label: c.name, suffix: c.goal, icon: 'i-lucide-user-round', onSelect: go(`/clienti/${c.id}`) })) },
  { id: 'templates', label: t('nav.templates'), items: templates.value.map(p => ({ label: p.name, icon: 'i-lucide-rows-3', onSelect: go(`/schede/${p.id}`) })) },
])
</script>

<template>
  <UModal v-model:open="open" :title="t('command.open')" :description="t('command.hint')" :close="false" :ui="{ header: 'sr-only', content: 'top-[12dvh] translate-y-0' }">
    <template #content>
      <UCommandPalette :groups="groups" :placeholder="t('command.placeholder')" class="h-96" close @update:open="open = $event">
        <template #empty>{{ t('command.empty') }}</template>
      </UCommandPalette>
    </template>
  </UModal>
</template>
