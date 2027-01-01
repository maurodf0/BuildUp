<script setup lang="ts">
import { goalTold, parseDecimal, shiftDay } from '@buildup/shared'
import type { GoalView } from '@buildup/shared'

/** Obiettivi con una data: quanto manca, e se il passo è quello giusto. */
const props = defineProps<{ data: ClientDetail }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useI18n()
const { attempt } = useErrors()
const { date, decimal, number } = useWhen()
const { exercises } = useExercises()
const open = ref(false)
const form = reactive({ kind: 'lift' as 'lift' | 'weight', exerciseId: '', reps: 1, target: '', dueOn: '' })
function start() {
  Object.assign(form, { kind: 'lift', exerciseId: '', reps: 1, target: '', dueOn: shiftDay(isoDay(), 84) })
  open.value = true
}
const target = computed(() => { const p = parseDecimal(form.target); return p.ok && Number(p.value) > 0 && Number(p.value) <= 999 ? p.value : undefined })
const wrong = computed(() => !!form.target.trim() && !target.value)
const chosen = computed(() => exercises.value.find(e => e.id === form.exerciseId))
const busy = ref(false)
async function save() {
  busy.value = true
  const lift = form.kind === 'lift'
  const body = { kind: form.kind, exerciseId: lift ? form.exerciseId : null, reps: lift ? form.reps : 1, target: target.value, startsOn: isoDay(), dueOn: form.dueOn }
  if (await attempt(() => $fetch(`/api/v1/clients/${props.data.id}/goals` as string, { method: 'POST', body }))) { open.value = false; emit('changed') }
  busy.value = false
}
const nameOf = (g: GoalView) => g.kind === 'weight' ? t('goal.weight') : g.reps > 1 ? t('goal.liftReps', { name: g.name, n: g.reps }) : g.name
const day = (d: string) => date(`${d}T12:00`)
const line = (g: GoalView) => t(`goal.state.${goalTold(g)}`, { current: number(g.current ?? 0), expected: number(g.expected ?? 0), due: day(g.dueOn), on: g.reachedOn ? day(g.reachedOn) : '' })
const remove = (g: GoalView) => attempt(async () => { await $fetch(`/api/v1/clients/${props.data.id}/goals/${g.id}` as string, { method: 'DELETE' }); emit('changed') })
</script>

<template>
  <section aria-labelledby="goals">
    <div class="flex flex-wrap items-center justify-between gap-3"><h2 id="goals" class="text-lg font-semibold text-highlighted">{{ t('goal.title') }}</h2><UButton v-if="!data.archivedAt && data.goals.length < 10" variant="soft" icon="i-lucide-plus" @click="start">{{ t('goal.add') }}</UButton></div>
    <p v-if="!data.goals.length" class="text-toned max-w-prose">{{ t('goal.empty') }}</p>
    <ul v-else class="mt-3 max-w-3xl">
      <li v-for="g in data.goals" :key="g.id" class="border-t border-default py-4">
        <div class="flex items-start justify-between gap-4">
          <div class="min-w-0"><h3 class="font-semibold text-highlighted">{{ nameOf(g) }}</h3><p class="num text-toned text-pretty"><UIcon v-if="g.state === 'reached'" name="i-lucide-circle-check" class="inline-block size-4 mr-1 align-[-2px] text-(--done)" />{{ line(g) }}</p></div>
          <div class="flex items-center gap-1 shrink-0"><span class="num text-xl font-bold text-highlighted">{{ decimal(String(g.target)) }} kg</span><UButton variant="ghost" color="neutral" icon="i-lucide-trash-2" :aria-label="t('goal.remove', { name: nameOf(g) })" @click="remove(g)" /></div>
        </div>
        <GoalBar v-if="g.start !== null" :goal="g" class="mt-2" />
        <div v-if="g.start !== null" class="num mt-1 flex justify-between text-sm text-muted"><span>{{ t('goal.from', { n: number(g.start) }) }}</span><span>{{ t('goal.due', { date: day(g.dueOn) }) }}</span></div>
      </li>
    </ul>
    <p v-if="data.goals.some(g => g.kind === 'lift')" class="text-sm text-muted">{{ t('goal.estimate') }}</p>
    <UModal v-model:open="open" :title="t('goal.add')" :description="t('goal.text')">
      <template #body>
        <form id="goal" class="space-y-4" @submit.prevent="save">
          <UFormField :label="t('goal.kindLabel')"><USelect v-model="form.kind" :items="(['lift', 'weight'] as const).map(k => ({ value: k, label: t(`goal.kind.${k}`) }))" class="w-full" /></UFormField>
          <template v-if="form.kind === 'lift'">
            <div v-if="chosen" class="flex items-center justify-between gap-3"><span class="font-medium text-highlighted">{{ chosen.name }}</span><UButton variant="ghost" size="sm" @click="form.exerciseId = ''">{{ t('goal.change') }}</UButton></div>
            <ExerciseInput v-else :exercises="exercises.filter(e => e.loaded && e.measure === 'reps')" :label="t('goal.exercise')" :placeholder="t('goal.exercise')" @pick="e => form.exerciseId = e.id" />
          </template>
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField :label="t(form.kind === 'lift' ? 'goal.load' : 'goal.target')" :error="wrong ? t('max.invalid') : undefined"><UInput v-model="form.target" inputmode="decimal" required class="num w-full"><template #trailing><span class="text-muted">kg</span></template></UInput></UFormField>
            <UFormField v-if="form.kind === 'lift'" :label="t('goal.reps')"><UInput v-model.number="form.reps" type="number" min="1" max="12" required class="num w-full" /></UFormField>
            <UFormField :label="t('goal.by')"><UInput v-model="form.dueOn" type="date" required :min="shiftDay(isoDay(), 1)" class="w-full" /></UFormField>
          </div>
          <p v-if="form.kind === 'weight'" class="text-sm text-muted">{{ t('goal.weightNote') }}</p>
        </form>
      </template>
      <template #footer><UButton variant="ghost" color="neutral" @click="open = false">{{ t('action.cancel') }}</UButton><UButton type="submit" form="goal" :loading="busy" :disabled="!target || (form.kind === 'lift' && !form.exerciseId)">{{ t('goal.save') }}</UButton></template>
    </UModal>
  </section>
</template>
