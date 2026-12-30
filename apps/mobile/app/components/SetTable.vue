<script setup lang="ts">
import type { Exercise, LoggedSet } from '@buildup/shared'

/** Le serie come barre: quelle fatte si accendono, quella di adesso è in primo piano, le altre aspettano. */
const props = defineProps<{
  count: number
  exercise: Exercise
  previous: LoggedSet[]
  done: LoggedSet[]
  activeIndex?: number
  /** Valori ancora da registrare, mostrati nella riga attiva. */
  pending: string
  editingId?: string
  /** Serie sotto cui si apre lo spazio `ask`. */
  askId?: string
  exerciseName: (id: string) => string
}>()
const emit = defineEmits<{ edit: [set: LoggedSet] }>()
defineSlots<{ ask?: () => unknown }>()
const format = useFormat()
const { t } = useI18n()
const rows = computed(() => Array.from({ length: props.count }, (_, index) => {
  const before = props.previous.find(s => s.setIndex === index)
  const set = props.done.find(s => s.setIndex === index)
  const active = set ? set.id === props.editingId : index === props.activeIndex && !props.editingId
  return { index, before, set, active, change: before && set ? change(before, set) : '' }
}))
/** Solo ciò che è cambiato: prima il carico, poi le ripetizioni. A parità non si dice nulla. */
function change(before: LoggedSet, set: LoggedSet) {
  if (before.exerciseId !== set.exerciseId) return ''
  const kg = Number(set.weightKg ?? 0) - Number(before.weightKg ?? 0)
  if (kg) return t('sets.kg', { n: format.signed(kg) })
  const amount = set.amount - before.amount
  return amount ? t(props.exercise.measure === 'seconds' ? 'sets.seconds' : 'sets.reps', { n: format.signed(amount) }) : ''
}
/** La colonna dice già di cosa si parla: "12 rip." basta, per intero lo legge chi usa la voce. */
const short = (set: LoggedSet) => set.weightKg === null && props.exercise.measure === 'reps' ? t('sets.reps', { n: set.amount }) : format.setValues(set, props.exercise)
const row = (r: { set?: LoggedSet, active: boolean }) => r.active ? 'bg-elevated text-highlighted [--edge:var(--ui-primary)] [--line:2px]' : r.set ? 'bg-(--selected) text-(--selected-text) [--edge:transparent]' : 'text-toned [--edge:var(--ui-border)]'
/** Il bordo è disegnato cella per cella, perché una riga di tabella non può averne uno arrotondato. */
const left = 'rounded-l-2xl shadow-[inset_var(--line,1px)_0_0_var(--edge),inset_0_var(--line,1px)_0_var(--edge),inset_0_calc(-1*var(--line,1px))_0_var(--edge)]'
const middle = 'shadow-[inset_0_var(--line,1px)_0_var(--edge),inset_0_calc(-1*var(--line,1px))_0_var(--edge)]'
const right = 'rounded-r-2xl shadow-[inset_calc(-1*var(--line,1px))_0_0_var(--edge),inset_0_var(--line,1px)_0_var(--edge),inset_0_calc(-1*var(--line,1px))_0_var(--edge)]'
</script>

<template>
  <table class="num table-fixed border-separate border-spacing-x-0 border-spacing-y-1.5 text-left">
    <caption class="sr-only">{{ $t('sets.caption', { name: exercise.name }) }}</caption>
    <thead class="text-sm text-muted">
      <tr>
        <th scope="col" class="w-[14%] pl-4"><span class="sr-only">{{ $t('sets.index') }}</span></th>
        <th scope="col" class="w-[31%] pl-2 font-normal">{{ $t('sets.before') }}</th>
        <th scope="col" class="font-normal">{{ $t('sets.now') }}</th>
        <th scope="col" class="w-10"><span class="sr-only">{{ $t('sets.state') }}</span></th>
      </tr>
    </thead>
    <tbody>
      <template v-for="r in rows" :key="r.index">
        <tr data-testid="set-row" class="text-lg" :class="row(r)" :aria-current="r.index === activeIndex && !r.set ? 'step' : undefined">
          <th scope="row" class="h-14 pl-4 font-semibold" :class="left">{{ r.index + 1 }}</th>
          <td class="pl-2" :class="[middle, { 'text-toned': r.set || r.active }]">{{ r.before ? short(r.before) : $t('sets.none') }}<span v-if="r.before?.extra?.length" class="block text-sm">{{ format.extras(r.before, exercise) }}</span></td>
          <td v-if="r.set" colspan="2" class="p-0" :class="right">
            <button type="button" class="flex w-full min-h-14 items-center justify-between rounded-r-2xl text-left font-bold active:bg-black/5" :aria-label="$t('sets.edit', { n: r.index + 1, values: format.setValues(r.set, exercise) })" @click="emit('edit', r.set)">
              <span class="py-1.5 leading-tight">
                {{ short(r.set) }}
                <span v-if="r.set.extra?.length" class="block text-base font-medium">{{ format.extras(r.set, exercise) }}</span>
                <span v-if="r.change || typeof r.set.rir === 'number'" class="block text-sm font-medium">{{ [r.change, typeof r.set.rir === 'number' && $t('effort.left', { n: r.set.rir === 4 ? '4+' : r.set.rir }, r.set.rir)].filter(Boolean).join(', ') }}</span>
                <span v-if="r.set.exerciseId !== exercise.id" class="block text-sm font-medium">{{ exerciseName(r.set.exerciseId) }}</span>
              </span>
              <span class="w-10 shrink-0 grid place-items-center"><UIcon name="i-lucide-check" class="size-6 text-(--done)" /></span>
            </button>
          </td>
          <td v-else colspan="2" :class="[right, r.active ? 'font-bold' : 'text-dimmed']">{{ r.active ? pending : $t('sets.none') }}</td>
        </tr>
        <tr v-if="askId && r.set?.id === askId"><td colspan="4" class="px-1 pt-1 pb-2"><slot name="ask" /></td></tr>
      </template>
    </tbody>
  </table>
</template>
