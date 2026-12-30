<script setup lang="ts">
interface Row { id: string, name: string, goal: string, archived: boolean, joined: boolean, tags: string[], renewsOn: string | null, lastWorkoutAt: string | null, coachId: string, coach: string | null, program: string | null }
type State = 'active' | 'idle' | 'waiting' | 'archived'
const { t } = useI18n()
const route = useRoute()
const { relative } = useWhen()
const { message } = useErrors()
const { data, error, status, refresh } = useFetch<Row[]>('/api/v1/clients', { key: 'clients', default: () => [] })
const stateOf = (c: Row): State => c.archived ? 'archived' : !c.joined ? 'waiting' : !c.lastWorkoutAt || Date.now() - new Date(c.lastWorkoutAt).getTime() > 7 * 86_400_000 ? 'idle' : 'active'
const query = ref('')
const filter = ref<State | 'all'>('all')
const filters = computed(() => (['all', 'active', 'idle', 'waiting', 'archived'] as const)
  .map(id => ({ id, n: data.value.filter(c => id === 'all' ? !c.archived : stateOf(c) === id).length })))
const tag = ref('')
const tags = computed(() => [...new Set(data.value.filter(c => !c.archived).flatMap(c => c.tags))].sort())
/** Solo per il titolare con dei collaboratori: chi segue chi. */
const coach = ref('')
const coaches = computed(() => [...new Map(data.value.filter(c => !c.archived).map(c => [c.coachId, c.coach ?? ''])).entries()].sort((a, b) => a[1].localeCompare(b[1])))
const rows = computed(() => data.value.filter(c => (!coach.value || c.coachId === coach.value) && (!tag.value || c.tags.includes(tag.value))
  && (filter.value === 'all' ? !c.archived : stateOf(c) === filter.value) && `${c.name} ${c.goal} ${c.program ?? ''} ${c.tags.join(' ')}`.toLowerCase().includes(query.value.trim().toLowerCase())))

const creating = ref(false)
watch(() => route.query.nuovo, (v) => { if (v) { creating.value = true; void navigateTo({ query: {} }, { replace: true }) } }, { immediate: true })
const form = reactive({ name: '', goal: '' })
const formError = ref('')
const busy = ref(false)
async function create() {
  busy.value = true
  formError.value = ''
  try {
    const { id } = await $fetch<{ id: string }>('/api/v1/clients', { method: 'POST', body: form })
    creating.value = false
    await navigateTo(`/clienti/${id}?invita=1`)
  }
  catch (e) { formError.value = message(e) }
  finally { busy.value = false }
}
const dot: Record<State, string> = { active: 'i-lucide-circle-check', idle: 'i-lucide-circle-pause', waiting: 'i-lucide-mail', archived: 'i-lucide-archive' }
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-12 max-w-7xl">
    <PageHead :title="t('nav.clients')"><UButton to="/clienti/importa" variant="ghost" color="neutral" icon="i-lucide-file-spreadsheet">{{ t('clients.import') }}</UButton><UButton icon="i-lucide-user-round-plus" @click="creating = true">{{ t('clients.add') }}</UButton></PageHead>
    <PeopleTabs />
    <PageState :pending="status === 'pending'" :error="error" :has-data="data.length > 0 || status === 'success'" @retry="refresh()">
      <EmptyState v-if="!data.length" :title="t('clients.emptyTitle')" :text="t('clients.emptyText')">
        <UButton icon="i-lucide-user-round-plus" @click="creating = true">{{ t('clients.add') }}</UButton>
        <UButton to="/clienti/importa" variant="soft" icon="i-lucide-file-spreadsheet">{{ t('import.title') }}</UButton>
      </EmptyState>
      <template v-else>
        <div class="flex flex-wrap items-center gap-x-5 gap-y-3 mb-4">
          <UInput v-model="query" type="search" icon="i-lucide-search" :placeholder="t('clients.search')" :aria-label="t('clients.search')" class="w-full sm:w-72" />
          <div role="group" :aria-label="t('clients.filter')" class="flex flex-wrap gap-1">
            <button
              v-for="f in filters" :key="f.id" type="button" :aria-pressed="filter === f.id"
              class="min-h-9 px-3 rounded-full text-sm font-medium transition-colors duration-100" :class="filter === f.id ? 'bg-(--selected) text-(--selected-text)' : 'text-toned hover:bg-muted'"
              @click="filter = f.id"
            >
              {{ t(`clients.state.${f.id}`) }} <span class="num opacity-80">{{ f.n }}</span>
            </button>
          </div>
        </div>
        <div v-if="coaches.length > 1" role="group" :aria-label="t('team.followedBy')" class="-mt-1 mb-4 flex flex-wrap gap-1.5"><button v-for="[x, label] in coaches" :key="x" type="button" :aria-pressed="coach === x" class="min-h-9 px-3 rounded-full text-sm font-medium ring ring-inset inline-flex items-center gap-1.5" :class="coach === x ? 'bg-(--selected) text-(--selected-text) ring-transparent' : 'text-toned ring-default hover:bg-muted'" @click="coach = coach === x ? '' : x"><UIcon name="i-lucide-user-round-cog" class="size-4" />{{ label }}</button></div>
        <div v-if="tags.length" role="group" :aria-label="t('client.tags')" class="-mt-2 mb-4 flex flex-wrap gap-1.5"><button v-for="x in tags" :key="x" type="button" :aria-pressed="tag === x" class="min-h-8 px-3 rounded-full text-sm font-medium ring ring-inset" :class="tag === x ? 'bg-(--selected) text-(--selected-text) ring-transparent' : 'text-toned ring-default hover:bg-muted'" @click="tag = tag === x ? '' : x">{{ x }}</button></div>
        <EmptyState v-if="!rows.length" :title="t('clients.noMatch')"><UButton variant="soft" @click="query = ''; filter = 'all'; tag = ''; coach = ''">{{ t('clients.reset') }}</UButton></EmptyState>
        <table v-else class="w-full text-left">
          <thead class="text-sm text-muted max-md:sr-only">
            <tr class="border-b border-default"><th class="py-2 font-medium">{{ t('clients.name') }}</th><th class="py-2 font-medium">{{ t('clients.program') }}</th><th v-if="coaches.length > 1" class="py-2 font-medium">{{ t('team.followedBy') }}</th><th class="py-2 font-medium">{{ t('clients.last') }}</th><th class="py-2 font-medium">{{ t('clients.status') }}</th></tr>
          </thead>
          <tbody>
            <tr v-for="c in rows" :key="c.id" class="relative border-b border-default hover:bg-muted transition-colors duration-100 max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:py-2.5">
              <td class="md:py-2.5 pr-4 max-md:w-full">
                <NuxtLink :to="`/clienti/${c.id}`" class="flex items-center gap-3 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-primary focus-visible:after:rounded-lg">
                  <PersonBadge :id="c.id" :name="c.name" />
                  <span class="min-w-0"><span class="block font-semibold text-highlighted">{{ c.name }}</span><span v-if="c.goal" class="block text-sm text-muted truncate max-w-80">{{ c.goal }}</span></span>
                </NuxtLink>
              </td>
              <td class="pr-4 text-toned max-md:text-sm max-md:pl-12" :class="{ 'max-md:hidden': !c.program }">{{ c.program ?? t('clients.noProgram') }}</td>
              <td v-if="coaches.length > 1" class="pr-4 text-toned max-md:text-sm max-md:pl-12">{{ c.coach }}</td>
              <td class="pr-4 text-toned max-md:text-sm max-md:hidden">{{ c.lastWorkoutAt ? relative(c.lastWorkoutAt) : '–' }}</td>
              <td class="text-toned text-sm max-md:pl-12" :class="{ 'max-md:!pl-0': c.program }"><span class="inline-flex items-center gap-1.5"><UIcon :name="dot[stateOf(c)]" class="size-4" :class="stateOf(c) === 'active' ? 'text-(--done)' : 'text-muted'" />{{ t(`clients.is.${stateOf(c)}`) }}</span></td>
            </tr>
          </tbody>
        </table>
      </template>
    </PageState>
    <UModal v-model:open="creating" :title="t('clients.add')" :description="t('clients.addText')">
      <template #body>
        <form id="new-client" class="space-y-4" @submit.prevent="create">
          <UFormField :label="t('clients.name')"><UInput v-model="form.name" class="w-full" required maxlength="80" autofocus /></UFormField>
          <UFormField :label="t('clients.goal')" :hint="t('state.optional')"><UInput v-model="form.goal" class="w-full" maxlength="500" /></UFormField>
          <p v-if="formError" role="alert" class="text-error font-medium">{{ formError }}</p>
        </form>
      </template>
      <template #footer>
        <UButton variant="ghost" color="neutral" @click="creating = false">{{ t('action.cancel') }}</UButton>
        <UButton type="submit" form="new-client" :loading="busy">{{ t('clients.create') }}</UButton>
      </template>
    </UModal>
  </div>
</template>
