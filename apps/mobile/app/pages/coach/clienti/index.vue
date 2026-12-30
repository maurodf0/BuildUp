<script setup lang="ts">
const { t } = useI18n()
const format = useFormat()
const clients = useCoachData<CoachClientRow[]>('clients')
const call = useCoachApi()
const problem = useProblem()
useTone(() => undefined)
const query = ref('')
const rows = computed(() => (clients.data ?? []).filter(c => !c.archived && `${c.name} ${c.goal} ${c.tags.join(' ')}`.toLowerCase().includes(query.value.trim().toLowerCase())))
const about = (c: CoachClientRow) => !c.joined ? t('coach.notJoined') : c.lastWorkoutAt ? t('coach.lastWorkout', { when: format.daysAgo(new Date(c.lastWorkoutAt).getTime()) }) : t('coach.task.never')

const creating = ref(false)
const form = reactive({ name: '', goal: '' })
const error = ref('')
const busy = ref(false)
async function create() {
  busy.value = true
  error.value = ''
  try {
    const { id } = await call<{ id: string }>('POST', 'clients', form)
    creating.value = false
    await navigateTo(`/coach/clienti/${id}?invita=1`)
  }
  catch (e) { error.value = problem(e) }
  finally { busy.value = false }
}
const input = 'w-full h-14 rounded-2xl bg-muted px-4 text-lg text-highlighted focus:outline-2 outline-primary'
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('coach.clients')"><p class="num text-lg">{{ clients.data ? t('coach.active', { n: clients.data.filter(c => !c.archived).length }, clients.data.filter(c => !c.archived).length) : '' }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-6">
      <CoachState :source="clients">
        <label v-if="(clients.data?.length ?? 0) > 5" class="mb-2 flex items-center gap-3 h-14 rounded-2xl bg-muted px-4 focus-within:outline-2 outline-primary"><UIcon name="i-lucide-search" class="size-5 shrink-0 text-muted" /><input v-model="query" type="search" enterkeyhint="search" :placeholder="t('coach.search')" :aria-label="t('coach.search')" class="w-full min-w-0 bg-transparent text-lg text-highlighted placeholder:text-muted focus:outline-none"></label>
        <NuxtLink v-for="c in rows" :key="c.id" :to="`/coach/clienti/${c.id}`" class="flex items-center gap-4 min-h-18 py-2 border-t border-default first-of-type:border-0 active:bg-muted">
          <span class="flex-1 min-w-0"><span class="block text-lg font-semibold leading-snug text-highlighted">{{ c.name }}</span><span class="block text-toned">{{ about(c) }}</span></span>
          <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
        </NuxtLink>
        <p v-if="!rows.length" class="py-4 text-lg text-toned">{{ t(query ? 'coach.noMatch' : 'coach.noClients') }}</p>
        <UButton class="mt-6" size="xl" block variant="soft" icon="i-lucide-user-round-plus" :label="t('coach.add')" @click="creating = true" />
      </CoachState>
    </main>
    <USlideover v-model:open="creating" side="bottom" :title="t('coach.add')">
      <template #body>
        <form id="new-client" class="space-y-4" @submit.prevent="create">
          <label class="block"><span class="block mb-1 text-sm text-muted">{{ t('access.name') }}</span><input v-model="form.name" required maxlength="80" :class="input"></label>
          <label class="block"><span class="block mb-1 text-sm text-muted">{{ t('coach.goal') }}</span><input v-model="form.goal" maxlength="500" :class="input"></label>
          <p v-if="error" role="alert" class="text-error">{{ error }}</p>
        </form>
      </template>
      <template #footer><UButton size="xl" block type="submit" form="new-client" :loading="busy" :label="t('coach.create')" /></template>
    </USlideover>
  </div>
</template>
