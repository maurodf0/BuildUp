<script setup lang="ts">
import { LEAD_STATES } from '@buildup/shared'
import type { LeadState } from '@buildup/shared'

/** Persone interessate, dalla prima richiesta al primo allenamento. */
const props = defineProps<{ data: GrowthData }>()
const emit = defineEmits<{ changed: [], page: [] }>()
const { t } = useI18n()
const { relative, date } = useWhen()
const { attempt, message } = useErrors()
const route = useRoute()
const filter = ref<LeadState | 'open'>('open')
const isOpen = (l: Lead) => l.state !== 'won' && l.state !== 'lost'
const filters = computed(() => (['open', ...LEAD_STATES] as const).map(id => ({ id, n: props.data.leads.filter(l => id === 'open' ? isOpen(l) : l.state === id).length })))
/** Prima chi va ricontattato, poi i più recenti. */
const due = (l: Lead) => isOpen(l) && !!l.nextOn && l.nextOn <= isoDay()
const list = computed(() => props.data.leads.filter(l => filter.value === 'open' ? isOpen(l) : l.state === filter.value)
  .toSorted((a, b) => Number(due(b)) - Number(due(a)) || Number(b.state === 'new') - Number(a.state === 'new') || b.createdAt.localeCompare(a.createdAt)))

const activeId = ref<string | undefined>(typeof route.query.richiesta === 'string' ? route.query.richiesta : undefined)
const active = computed(() => props.data.leads.find(l => l.id === activeId.value))
const opened = computed({ get: () => !!active.value, set: (v) => { if (!v) activeId.value = undefined } })
const note = ref('')
watch(active, (a, old) => { if (a?.id !== old?.id) note.value = a?.note ?? '' }, { immediate: true })
async function patch(id: string, body: Partial<Pick<Lead, 'state' | 'note' | 'nextOn'>>) {
  if (await attempt(() => $fetch(`/api/v1/leads/${id}` as string, { method: 'PATCH', body }))) emit('changed')
}
const writing = ref(false)
const contacted = () => { if (active.value?.state === 'new') void patch(active.value.id, { state: 'contacted' }) }
const convert = () => attempt(async () => {
  const { id } = await $fetch<{ id: string }>(`/api/v1/leads/${active.value!.id}/client` as string, { method: 'POST' })
  clearNuxtData('clients')
  await navigateTo(`/clienti/${id}?invita=1`)
})
const deleting = ref(false)
async function remove() {
  if (await attempt(() => $fetch(`/api/v1/leads/${active.value!.id}` as string, { method: 'DELETE' }))) { activeId.value = undefined; emit('changed') }
}
const adding = ref(false)
const empty = () => ({ name: '', phone: '', email: '', goal: '', message: '', source: 'diretto' })
const form = reactive(empty())
const error = ref('')
async function add() {
  error.value = ''
  try {
    await $fetch('/api/v1/leads', { method: 'POST', body: form })
    adding.value = false
    Object.assign(form, empty())
    emit('changed')
  }
  catch (e) { error.value = message(e) }
}
const color: Record<LeadState, string> = { new: 'bg-(--selected) text-(--selected-text)', contacted: 'bg-muted text-toned', trial: 'bg-(--rest) text-(--rest-text)', won: 'bg-muted text-(--done)', lost: 'bg-muted text-muted' }
</script>

<template>
  <div>
    <EmptyState v-if="!data.leads.length" :title="t('growth.emptyTitle')" :text="t('growth.emptyText')">
      <UButton icon="i-lucide-globe" @click="emit('page')">{{ t('growth.toPage') }}</UButton><UButton variant="outline" color="neutral" icon="i-lucide-plus" @click="adding = true">{{ t('growth.add') }}</UButton>
    </EmptyState>
    <template v-else>
      <div class="flex flex-wrap items-center gap-3 mb-3">
        <div role="group" :aria-label="t('growth.filter')" class="flex flex-wrap gap-1">
          <button v-for="f in filters" :key="f.id" type="button" :aria-pressed="filter === f.id" class="min-h-9 px-3 rounded-full text-sm font-medium" :class="filter === f.id ? 'bg-(--selected) text-(--selected-text)' : 'text-toned hover:bg-muted'" @click="filter = f.id">{{ t(`growth.state.${f.id}`) }} <span class="num opacity-80">{{ f.n }}</span></button>
        </div>
        <UButton class="ml-auto" variant="soft" icon="i-lucide-plus" @click="adding = true">{{ t('growth.add') }}</UButton>
      </div>
      <p v-if="!list.length" class="py-6 text-muted">{{ t('growth.noneHere') }}</p>
      <ul>
        <li v-for="l in list" :key="l.id" class="border-b border-default">
          <button type="button" class="w-full flex items-center gap-3 min-h-16 py-2.5 -mx-3 px-3 rounded-xl text-left hover:bg-muted transition-colors duration-100" @click="activeId = l.id">
            <PersonBadge :id="l.id" :name="l.name" />
            <span class="min-w-0 flex-1">
              <span class="flex flex-wrap items-center gap-x-2"><span class="font-semibold text-highlighted">{{ l.name }}</span><span class="rounded-full px-2 py-0.5 text-xs font-semibold" :class="color[l.state]">{{ t(`growth.is.${l.state}`) }}</span></span>
              <span class="block text-sm text-muted truncate">{{ [l.goal, t('growth.from', { source: l.source }), relative(l.createdAt)].filter(Boolean).join(' · ') }}</span>
            </span>
            <span v-if="l.nextOn && isOpen(l)" class="text-sm shrink-0" :class="due(l) ? 'font-semibold text-(--selected-text)' : 'text-muted'">{{ t('growth.recall', { when: relative(l.nextOn) }) }}</span>
          </button>
        </li>
      </ul>
    </template>

    <USlideover v-model:open="opened" side="right" :title="active?.name ?? ''" :description="active ? `${t('growth.arrived', { date: date(active.createdAt) })}, ${t('growth.from', { source: active.source })}` : ''">
      <template v-if="active" #body>
        <div class="space-y-6">
          <div class="flex flex-wrap gap-2">
            <UButton icon="i-lucide-message-circle" @click="writing = true">{{ t('growth.write') }}</UButton>
            <UButton v-if="active.clientId" variant="soft" :to="`/clienti/${active.clientId}`" icon="i-lucide-user-round">{{ t('growth.openClient') }}</UButton>
            <UButton v-else variant="soft" icon="i-lucide-user-round-plus" @click="convert">{{ t('growth.convert') }}</UButton>
          </div>
          <dl class="space-y-3">
            <div v-for="k in (['goal', 'message', 'phone', 'email'] as const).filter(x => active![x])" :key="k"><dt class="text-sm text-muted">{{ t(`growth.field.${k}`) }}</dt><dd class="text-highlighted whitespace-pre-line break-words">{{ active[k] }}</dd></div>
          </dl>
          <UFormField :label="t('growth.stateLabel')"><USelect :model-value="active.state" :items="LEAD_STATES.map(s => ({ value: s, label: t(`growth.is.${s}`) }))" class="w-full" @update:model-value="patch(active.id, { state: $event as LeadState })" /></UFormField>
          <UFormField :label="t('growth.next')" :help="t('growth.nextHelp')"><UInput type="date" :model-value="active.nextOn ?? ''" class="w-full" @change="patch(active.id, { nextOn: ($event.target as HTMLInputElement).value || null })" /></UFormField>
          <UFormField :label="t('growth.note')"><UTextarea v-model="note" :rows="4" autoresize maxlength="5000" class="w-full" @change="patch(active.id, { note })" /></UFormField>
          <UButton variant="ghost" color="error" class="-ml-2" icon="i-lucide-trash-2" @click="deleting = true">{{ t('growth.delete') }}</UButton>
        </div>
      </template>
    </USlideover>
    <MessageDialog v-if="active" v-model:open="writing" :name="active.name" :phone="active.phone" :email="active.email" :kinds="['first', 'trial', 'again']" @sent="contacted" />
    <ConfirmDialog v-model:open="deleting" :title="t('growth.deleteTitle')" :text="t('growth.deleteText')" :action="t('growth.delete')" @confirm="remove" />
    <UModal v-model:open="adding" :title="t('growth.add')" :description="t('growth.addText')">
      <template #body>
        <form id="new-lead" class="space-y-4" @submit.prevent="add">
          <UFormField :label="t('clients.name')"><UInput v-model="form.name" required maxlength="80" autofocus class="w-full" /></UFormField>
          <div class="grid sm:grid-cols-2 gap-4">
            <UFormField :label="t('growth.field.phone')"><UInput v-model="form.phone" type="tel" maxlength="30" class="w-full" :required="!form.email" /></UFormField>
            <UFormField :label="t('growth.field.email')"><UInput v-model="form.email" type="email" maxlength="200" class="w-full" /></UFormField>
          </div>
          <UFormField :label="t('growth.field.goal')" :hint="t('state.optional')"><UInput v-model="form.goal" maxlength="120" class="w-full" /></UFormField>
          <p v-if="error" role="alert" class="text-error font-medium">{{ error }}</p>
        </form>
      </template>
      <template #footer><UButton variant="ghost" color="neutral" @click="adding = false">{{ t('action.cancel') }}</UButton><UButton type="submit" form="new-lead">{{ t('clients.create') }}</UButton></template>
    </UModal>
  </div>
</template>
