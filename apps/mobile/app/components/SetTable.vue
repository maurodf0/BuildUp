<script setup lang="ts">
import type { Exercise, LoggedSet } from '@buildup/shared'

const props = defineProps<{
  count: number
  exercise: Exercise
  previous: LoggedSet[]
  done: LoggedSet[]
  activeIndex?: number
  /** Valori ancora da registrare, mostrati nella riga attiva. */
  pending: string
  editingId?: string
  exerciseName: (id: string) => string
}>()
const emit = defineEmits<{ edit: [set: LoggedSet] }>()
const format = useFormat()
const rows = computed(() => Array.from({ length: props.count }, (_, index) => ({
  index,
  before: props.previous.find(s => s.setIndex === index),
  set: props.done.find(s => s.setIndex === index),
})))
</script>

<template>
  <table class="num table-fixed border-separate border-spacing-0 text-left">
    <caption class="sr-only">{{ $t('sets.caption', { name: exercise.name }) }}</caption>
    <thead class="text-sm text-muted">
      <tr>
        <th scope="col" class="w-16 pb-1.5 pl-3 font-normal">{{ $t('sets.index') }}</th>
        <th scope="col" class="pb-1.5 font-normal">{{ $t('sets.before') }}</th>
        <th scope="col" class="pb-1.5 font-normal">{{ $t('sets.now') }}</th>
        <th scope="col" class="w-12"><span class="sr-only">{{ $t('sets.state') }}</span></th>
      </tr>
    </thead>
    <tbody>
      <tr
        v-for="row in rows" :key="row.index" data-testid="set-row"
        class="text-lg" :class="(row.set ? row.set.id === editingId : row.index === activeIndex && !editingId) ? 'bg-(--selected) text-(--selected-text)' : ''"
        :aria-current="row.index === activeIndex && !row.set ? 'step' : undefined"
      >
        <th scope="row" class="h-13 rounded-l-2xl pl-3 font-medium">{{ row.index + 1 }}</th>
        <td class="text-muted">{{ row.before ? format.setValues(row.before, exercise) : $t('sets.none') }}<span v-if="row.before?.extra?.length" class="block text-sm">{{ format.extras(row.before, exercise) }}</span></td>
        <td v-if="row.set" colspan="2" class="rounded-r-2xl p-0">
          <button
            type="button" class="flex w-full min-h-13 items-center justify-between rounded-2xl text-left font-semibold text-highlighted active:bg-muted transition-colors duration-100"
            :aria-label="$t('sets.edit', { n: row.index + 1, values: format.setValues(row.set, exercise) })" @click="emit('edit', row.set)"
          >
            <span>
              {{ format.setValues(row.set, exercise) }}
              <span v-if="row.set.extra?.length" class="block text-base font-medium">{{ format.extras(row.set, exercise) }}</span>
              <span v-if="typeof row.set.rir === 'number'" class="block text-sm font-normal text-muted">{{ $t('effort.left', { n: row.set.rir === 4 ? '4+' : row.set.rir }, row.set.rir) }}</span>
              <span v-if="row.set.exerciseId !== exercise.id" class="block text-sm font-normal text-muted">{{ exerciseName(row.set.exerciseId) }}</span>
            </span>
            <span class="w-12 grid place-items-center"><UIcon name="i-lucide-check" class="size-6 text-(--done)" /></span>
          </button>
        </td>
        <td v-else colspan="2" class="rounded-r-2xl" :class="row.index === activeIndex && !editingId ? 'font-semibold' : 'text-dimmed'">
          {{ row.index === activeIndex && !editingId ? pending : $t('sets.none') }}
        </td>
      </tr>
    </tbody>
  </table>
</template>
