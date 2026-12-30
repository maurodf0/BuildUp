<script setup lang="ts">
import type { Days, Exercise } from '@buildup/shared'
import type { OwnProgram } from '~/db/repository'

const { t } = useI18n()
const { $database } = useNuxtApp()
const account = useAccountStore()
const store = useWorkoutStore()
const sync = useSyncStore()
const library = useLibrary()
const plan = usePlanDraft()
if (!account.solo) await navigateTo('/', { replace: true })
useTone(() => undefined)

const programs = shallowRef<OwnProgram[]>()
const starters = shallowRef<{ name: string, days: Days }[]>([])
const load = async () => { programs.value = await (await $database()).programs() }
onMounted(async () => {
  await Promise.all([plan.load(), library.load(), load()])
  starters.value = (await import('@buildup/shared/library')).starterPrograms()
})
watch(() => sync.syncedAt, load)
const creating = ref(false)
const removing = shallowRef<OwnProgram>()

async function edit(draft: Parameters<typeof plan.open>[0]) {
  await plan.open(draft)
  creating.value = false
  await navigateTo('/schede/modifica')
}
const pick = (starter: { name: string, days: Days }) => {
  const used = new Set(starter.days.flatMap(d => d.blocks).flatMap(b => b.slots).map(s => s.exerciseId))
  // Un esercizio con lo stesso nome può avere già uno storico con un altro id: si usa quello.
  const ids = new Map<string, Exercise>()
  for (const id of used) {
    const base = library.base.value.get(id)!
    ids.set(id, library.all.value.find(e => e.name === base.name) ?? base)
  }
  const days = starter.days.map(d => ({ ...d, blocks: d.blocks.map(b => ({ ...b, slots: b.slots.map(s => ({ ...s, exerciseId: ids.get(s.exerciseId)!.id })) })) }))
  return edit({ ...plan.blank(), name: starter.name, days, exercises: [...ids.values()] })
}
async function use(program: OwnProgram) {
  await (await $database()).saveProgram(program.programId, program.content, Date.now())
  await Promise.all([load(), store.loadToday()])
  sync.request()
}
async function remove() {
  await (await $database()).removeProgram(removing.value!.programId, Date.now())
  removing.value = undefined
  await Promise.all([load(), store.loadToday()])
  sync.request()
}
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="t('plans.title')"><p class="text-lg text-pretty">{{ programs?.length ? t('plans.text') : t('plans.emptyText') }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-8 -mt-6">
      <button v-if="plan.draft.value" type="button" class="mb-6 w-full flex items-center gap-4 min-h-18 px-4 py-2 rounded-3xl bg-(--selected) text-(--selected-text) text-left active:brightness-95" @click="navigateTo('/schede/modifica')">
        <UIcon name="i-lucide-pencil-line" class="size-6 shrink-0" /><span class="flex-1"><span class="block text-lg font-semibold">{{ t('plans.draft') }}</span><span class="block text-sm">{{ t('plans.draftText', { name: plan.draft.value.name || t('plan.unnamed') }) }}</span></span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0" />
      </button>

      <ul v-if="programs?.length" class="mb-6">
        <li v-for="(p, i) in programs" :key="p.programId" class="border-t border-default first:border-0 py-5">
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              <h2 class="text-xl leading-snug font-semibold text-highlighted">{{ p.content.name }}</h2>
              <p class="num mt-0.5 flex items-center gap-2 text-toned">{{ t('plans.days', { n: p.content.days.length }, p.content.days.length) }}<span v-if="i === 0" class="inline-flex items-center gap-1 font-semibold text-(--selected-text)"><UIcon name="i-lucide-check" class="size-4" />{{ t('plans.inUse') }}</span></p>
            </div>
            <button type="button" class="size-12 -mt-1.5 -mr-3 shrink-0 grid place-items-center rounded-full text-toned active:bg-muted" :aria-label="`${t('plans.delete')}: ${p.content.name}`" @click="removing = p"><UIcon name="i-lucide-trash-2" class="size-5" /></button>
          </div>
          <ol class="mt-3 space-y-2">
            <li v-for="(d, n) in p.content.days" :key="d.id" :data-tone="n % 5" class="flex gap-3">
              <span class="num mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-(--tone) text-sm font-bold text-white">{{ n + 1 }}</span>
              <span class="min-w-0"><span class="block font-semibold text-highlighted">{{ d.name }}</span><span class="block text-sm text-toned">{{ d.blocks.flatMap(b => b.slots).map(s => p.content.exercises.find(e => e.id === s.exerciseId)?.name).join(', ') }}</span></span>
            </li>
          </ol>
          <div class="mt-4 flex gap-3">
            <UButton v-if="i" size="xl" class="flex-1 justify-center" :label="t('plans.use')" @click="use(p)" />
            <UButton size="xl" variant="soft" class="flex-1 justify-center" icon="i-lucide-pencil" :label="t('plans.edit')" @click="edit(plan.from(p.programId, p.content))" />
          </div>
        </li>
      </ul>
      <UButton size="xl" block :variant="programs?.length ? 'outline' : 'solid'" :color="programs?.length ? 'neutral' : 'primary'" icon="i-lucide-plus" :label="t('plans.new')" @click="creating = true" />
    </main>

    <USlideover v-model:open="creating" side="bottom" :title="t('plans.new')">
      <template #body>
        <UButton size="xl" block :label="t('plans.blank')" @click="edit(plan.blank())" />
        <h3 class="mt-6 font-semibold text-highlighted">{{ t('plans.ready') }}</h3>
        <ul>
          <li v-for="s in starters" :key="s.name" class="border-t border-default first:border-0">
            <button type="button" class="w-full flex items-center gap-3 min-h-16 py-3 text-left active:bg-muted" @click="pick(s)">
              <span class="flex-1"><span class="block text-lg font-medium text-highlighted">{{ s.name }}</span><span class="block text-sm text-toned">{{ s.days.map(d => d.name).join(', ') }}</span></span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" />
            </button>
          </li>
        </ul>
      </template>
    </USlideover>
    <USlideover :open="!!removing" side="bottom" :title="t('plans.deleteTitle')" :description="t('plans.deleteText')" @update:open="v => { if (!v) removing = undefined }">
      <template #footer><div class="w-full space-y-2"><UButton size="xl" block color="error" :label="t('plans.delete')" @click="remove" /><UButton size="xl" block variant="ghost" color="neutral" :label="t('edit.cancel')" @click="removing = undefined" /></div></template>
    </USlideover>
  </div>
</template>
