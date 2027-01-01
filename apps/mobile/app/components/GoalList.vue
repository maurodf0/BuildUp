<script setup lang="ts">
import { goalTold, parseDecimal, shiftDay, stepDecimal } from '@buildup/shared'
import type { Exercise, GoalView } from '@buildup/shared'

/** Obiettivi con una data. Con un coach si leggono soltanto; chi si allena da solo li scrive qui. */
const { t } = useI18n()
const account = useAccountStore()
const sync = useSyncStore()
const format = useFormat()
const problem = useProblem()
const goals = computed(() => account.extras?.goals ?? [])
const nameOf = (g: GoalView) => g.kind === 'weight' ? t('measure.weight') : g.reps > 1 ? t('goal.liftReps', { name: g.name, n: g.reps }) : g.name
const day = (d: string) => format.shortDay(new Date(`${d}T12:00`).getTime())
const line = (g: GoalView) => t(`goal.state.${goalTold(g)}`, { current: format.number(g.current ?? 0), expected: format.number(g.expected ?? 0), due: day(g.dueOn), on: g.reachedOn ? day(g.reachedOn) : '' })

const [picking, adding, busy] = [ref(false), ref(false), ref(false)]
const error = ref('')
const exercise = shallowRef<Exercise>()
const value = ref('')
const dueOn = ref('')
function chosen([first]: Exercise[]) {
  picking.value = false
  exercise.value = first
  value.value = error.value = ''
  dueOn.value = shiftDay(isoDay(), 84)
  adding.value = true
}
const step = (direction: 1 | -1) => { const now = parseDecimal(value.value); value.value = format.decimal(stepDecimal(now.ok ? now.value : '0', exercise.value?.step ?? '2.5', direction)) }
/** Serve la rete: se manca, il messaggio lo dice e ciò che è scritto resta. */
async function run(job: () => Promise<unknown>): Promise<boolean> {
  busy.value = true
  error.value = ''
  try { await job(); await sync.run(true); return true }
  catch (e) { error.value = problem(e); return false }
  finally { busy.value = false }
}
async function save() {
  const parsed = parseDecimal(value.value)
  if (!parsed.ok || Number(parsed.value) <= 0) { error.value = t('error.format'); return }
  if (!dueOn.value || dueOn.value <= isoDay()) { error.value = t('goal.future'); return }
  adding.value = !await run(() => account.api.call('POST', '/api/v1/client/goals', { kind: 'lift', exerciseId: exercise.value!.id, reps: 1, target: parsed.value, startsOn: isoDay(), dueOn: dueOn.value }))
}
const removing = ref<GoalView>()
async function remove() {
  const { id } = removing.value!
  removing.value = undefined
  await run(() => account.api.call('DELETE', `/api/v1/client/goals/${id}`))
}
/** Gli esercizi scritti sul telefono il server non li conosce: per quelli non si può fissare un obiettivo. */
const { all, load } = useLibrary()
onMounted(() => { if (account.solo) void load() })
const source = computed(() => all.value.filter(e => e.loaded && e.measure === 'reps' && (e.id.startsWith('base-') || account.extras?.library.some(x => x.id === e.id))))
</script>

<template>
  <section v-if="goals.length || (account.solo && source.length)" aria-labelledby="goals">
    <h2 id="goals" class="text-xl font-semibold text-highlighted">{{ t('goal.title') }}</h2>
    <p v-if="!goals.length" class="mt-1 text-toned text-pretty">{{ t('goal.empty') }}</p>
    <p v-if="error && !adding" role="alert" class="mt-2 text-error">{{ error }}</p>
    <ul>
      <li v-for="g in goals" :key="g.id" class="border-t border-default first:border-0 py-4">
        <div class="flex items-start justify-between gap-4"><h3 class="text-lg font-semibold leading-snug text-highlighted">{{ nameOf(g) }}</h3><strong class="num shrink-0 text-2xl font-bold tracking-tight text-highlighted">{{ t('sets.kg', { n: format.number(g.target) }) }}</strong></div>
        <p class="num mt-0.5 text-toned text-pretty"><UIcon v-if="g.state === 'reached'" name="i-lucide-circle-check" class="inline-block size-4.5 mr-1 align-[-3px] text-(--done)" />{{ line(g) }}</p>
        <template v-if="g.start !== null"><GoalBar :goal="g" class="mt-2" /><div class="num mt-1 flex justify-between text-sm text-muted"><span>{{ t('goal.from', { n: format.number(g.start) }) }}</span><span>{{ t('goal.due', { date: day(g.dueOn) }) }}</span></div></template>
        <UButton v-if="account.solo" class="-ml-3 mt-1 min-h-12" size="lg" variant="ghost" color="neutral" icon="i-lucide-trash-2" :disabled="busy" :label="t('goal.remove')" :aria-label="t('goal.removeOf', { name: nameOf(g) })" @click="removing = g" />
      </li>
    </ul>
    <p v-if="goals.some(g => g.kind === 'lift' && g.current !== null)" class="text-sm text-muted text-pretty">{{ t('goal.estimate') }}</p>
    <UButton v-if="account.solo && goals.length < 10" class="mt-2" size="xl" block variant="soft" icon="i-lucide-plus" :label="t('goal.add')" @click="error = ''; picking = true" />
    <ExerciseSheet v-model:open="picking" single :source="source" :confirm="() => t('goal.choose')" @pick="chosen" />
    <USlideover v-model:open="adding" side="bottom" :title="exercise?.name ?? ''" :description="t('goal.text')">
      <template #body>
        <StepperField v-model="value" label="kg" inputmode="decimal" :decrease="t('field.amountLess')" :increase="t('field.amountMore')" :error="error || undefined" @step="step" />
        <label class="mt-5 block"><span class="mb-1 block text-toned">{{ t('goal.by') }}</span><input v-model="dueOn" type="date" :min="shiftDay(isoDay(), 1)" class="num w-full h-14 rounded-2xl bg-muted px-4 text-lg text-highlighted focus:outline-2 outline-primary"></label>
      </template>
      <template #footer><UButton size="xl" block :loading="busy" :label="t('goal.save')" @click="save" /></template>
    </USlideover>
    <USlideover :open="!!removing" side="bottom" :title="t('goal.removeTitle')" :description="removing && nameOf(removing)" @update:open="v => { if (!v) removing = undefined }">
      <template #footer><div class="w-full space-y-2"><UButton size="xl" block color="error" :label="t('goal.remove')" @click="remove" /><UButton size="xl" block variant="ghost" color="neutral" :label="t('edit.cancel')" @click="removing = undefined" /></div></template>
    </USlideover>
  </section>
</template>
