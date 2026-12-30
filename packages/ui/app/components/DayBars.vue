<script setup lang="ts">
/** Un totale al giorno. Un giorno senza dato resta vuoto: non è uno zero. La linea è l'obiettivo. */
const props = defineProps<{ days: { day: string, value: number | null }[], label: string, format: (value: number) => string, date: (at: number) => string, missing: string, goal?: number | null, goalLabel?: string }>()
const top = computed(() => Math.max(1, props.goal ?? 0, ...props.days.map(d => d.value ?? 0)) * 1.08)
const at = (day: string) => new Date(`${day}T12:00`).getTime()
</script>

<template>
  <figure class="relative">
    <figcaption class="mb-3 flex flex-wrap items-baseline justify-between gap-x-4"><span class="font-medium text-highlighted">{{ label }}</span><span v-if="goalLabel" class="num text-sm text-muted">{{ goalLabel }}</span></figcaption>
    <div class="relative flex items-end gap-1 h-28 border-b border-accented" aria-hidden="true">
      <span v-for="d in days" :key="d.day" class="flex-1 min-w-0 rounded-t-[4px]" :title="`${date(at(d.day))}: ${d.value === null ? missing : format(d.value)}`" :class="d.value === null ? '' : goal && d.value < goal ? 'bg-(--ui-primary) opacity-45' : 'bg-(--ui-primary)'" :style="{ height: d.value === null ? '100%' : `${Math.max(2, d.value / top * 100)}%` }" />
      <span v-if="goal" class="absolute inset-x-0 border-t-2 border-dashed border-(--ui-text-muted)" :style="{ bottom: `${goal / top * 100}%` }" />
    </div>
    <div class="mt-1.5 flex justify-between text-xs text-muted" aria-hidden="true"><span>{{ date(at(days[0]!.day)) }}</span><span>{{ date(at(days.at(-1)!.day)) }}</span></div>
    <div class="sr-only"><table><caption>{{ label }}</caption><tbody><tr v-for="d in days" :key="d.day"><th scope="row">{{ date(at(d.day)) }}</th><td>{{ d.value === null ? missing : format(d.value) }}</td></tr></tbody></table></div>
  </figure>
</template>
