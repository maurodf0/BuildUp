<script setup lang="ts">
import type { MuscleWeeks } from '@buildup/shared'

/** Serie per muscolo: la settimana in corso in cifre, le precedenti come barre accanto. */
const props = defineProps<{ rows: MuscleWeeks[], label: string, thisWeek: string, average: string }>()
const top = computed(() => Math.max(1, ...props.rows.flatMap(r => r.weeks)))
const mean = (r: MuscleWeeks) => {
  const past = r.weeks.slice(0, -1)
  return past.length ? Math.round(past.reduce((a, b) => a + b, 0) / past.length) : 0
}
</script>

<template>
  <table class="w-full">
    <caption class="sr-only">{{ label }}</caption>
    <thead><tr class="text-sm text-muted"><th class="text-left font-normal pb-1"><span class="sr-only">{{ label }}</span></th><th aria-hidden="true" /><th class="text-right font-normal pb-1 pl-3">{{ thisWeek }}</th><th class="text-right font-normal pb-1 pl-3">{{ average }}</th></tr></thead>
    <tbody>
      <tr v-for="r in rows" :key="r.muscle" class="border-t border-default">
        <th scope="row" class="py-2.5 text-left font-medium text-highlighted first-letter:uppercase">{{ r.muscle }}</th>
        <td aria-hidden="true" class="pl-3 w-24"><span class="flex h-7 items-end gap-0.5"><span v-for="(n, i) in r.weeks" :key="i" class="flex-1 rounded-t-[2px]" :class="n ? i === r.weeks.length - 1 ? 'bg-(--ui-primary)' : 'bg-(--ui-primary) opacity-45' : 'bg-accented'" :style="{ height: n ? `${Math.max(12, n / top * 100)}%` : '2px' }" /></span></td>
        <td class="num pl-3 text-right text-lg font-bold text-highlighted">{{ r.weeks.at(-1) }}</td>
        <td class="num pl-3 text-right text-muted">{{ mean(r) }}</td>
      </tr>
    </tbody>
  </table>
</template>
