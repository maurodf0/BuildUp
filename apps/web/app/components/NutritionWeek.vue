<script setup lang="ts">
import { KCAL_PER_GRAM, macros } from '@buildup/shared'
import type { DayTarget } from '@buildup/shared'

/** Sette giorni a colpo d'occhio: altezza per le calorie, strati per i macronutrienti. */
const props = defineProps<{ days: DayTarget[] }>()
const week = defineModel<string[]>('week', { required: true })
const { t } = useI18n()
const { language, number } = useWhen()
/** Il 4 gennaio 2027 è un lunedì. */
const label = (i: number, weekday: 'short' | 'long') => new Intl.DateTimeFormat(language.value, { weekday, timeZone: 'UTC' }).format(Date.UTC(2027, 0, 4 + i))
const dayOf = (i: number) => props.days.find(d => d.id === week.value[i]) ?? props.days[0]!
const top = computed(() => Math.max(1, ...props.days.map(d => Number(d.kcal) || 0)))
const energy = (d: DayTarget) => Math.max(1, macros.reduce((n, m) => n + (Number(d[m]) || 0) * KCAL_PER_GRAM[m], 0))
</script>

<template>
  <ol class="grid gap-x-3 gap-y-2 sm:grid-cols-7" :aria-label="t('nutrition.week')">
    <li v-for="(_, i) in 7" :key="i" class="min-w-0 max-sm:grid max-sm:grid-cols-[3rem_minmax(0,1fr)_5.5rem] max-sm:items-center max-sm:gap-3 sm:text-center">
      <span class="font-medium text-highlighted first-letter:uppercase sm:hidden">{{ label(i, 'short') }}</span>
      <div class="hidden sm:flex h-40 items-end justify-center" aria-hidden="true">
        <span class="w-full max-w-14 flex flex-col-reverse gap-0.5 overflow-hidden rounded-t-lg transition-[height] duration-150" :style="{ height: `${(Number(dayOf(i).kcal) || 0) / top * 100}%` }">
          <span v-for="m in macros" :key="m" class="w-full" :style="{ background: `var(--macro-${m})`, height: `${(Number(dayOf(i)[m]) || 0) * KCAL_PER_GRAM[m] / energy(dayOf(i)) * 100}%` }" />
        </span>
      </div>
      <p class="hidden sm:block mt-2 font-semibold text-highlighted first-letter:uppercase">{{ label(i, 'short') }}</p>
      <USelect v-model="week[i]" :items="days.map(d => ({ value: d.id, label: d.name || t('nutrition.unnamed') }))" :aria-label="t('nutrition.dayOf', { day: label(i, 'long') })" class="w-full sm:mt-1" :ui="{ base: 'sm:h-auto sm:min-h-14 sm:px-2 sm:justify-center', value: 'sm:whitespace-normal sm:text-center sm:text-sm sm:leading-tight', trailing: 'sm:hidden' }" />
      <p class="num text-sm text-toned max-sm:text-right sm:mt-1">{{ number(Number(dayOf(i).kcal) || 0) }} kcal</p>
    </li>
  </ol>
</template>
