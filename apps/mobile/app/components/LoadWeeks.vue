<script setup lang="ts">
import { loadWeeks } from '@buildup/shared'
import type { Exercise, LoggedSet } from '@buildup/shared'

/** Quanto lavoro ogni settimana. Si calcola sul telefono, quindi c'è anche senza rete. */
const props = defineProps<{ sessions: { startedAt: number, status: string, sets: LoggedSet[] }[], exercises: Exercise[] }>()
const { t } = useI18n()
const format = useFormat()
const READINGS = ['volume', 'sets', 'effort'] as const
const reading = ref<typeof READINGS[number]>('volume')
const weeks = computed(() => loadWeeks(props.sessions.map(s => ({ ...s, endedAt: null, snapshot: { exercises: props.exercises } })), 8))
const bars = computed(() => weeks.value.map(w => ({ at: w.at, value: reading.value === 'effort' ? w.rir === null ? 0 : Math.round((10 - w.rir) * 10) / 10 : Math.round(w[reading.value]) })))
const short = (v: number) => format.number(reading.value === 'volume' ? v / 1000 : v)
const unit = computed(() => ({ volume: 'kg', sets: t('work.unit'), effort: '' })[reading.value])
</script>

<template>
  <section v-if="weeks.some(w => w.workouts)" aria-labelledby="work">
    <h2 id="work" class="text-xl font-semibold text-highlighted">{{ t('work.title') }}</h2>
    <div role="group" :aria-label="t('progress.reading')" class="mt-2 mb-3 flex gap-1">
      <button v-for="r in READINGS" :key="r" type="button" :aria-pressed="reading === r" class="h-12 px-4 rounded-full font-medium" :class="reading === r ? 'bg-(--selected) text-(--selected-text)' : 'text-toned'" @click="reading = r">{{ t(`work.readings.${r}`) }}</button>
    </div>
    <p v-if="reading === 'effort' && !bars.some(b => b.value)" class="py-4 text-toned text-pretty">{{ t('work.noEffort') }}</p>
    <WeekBars v-else :bars="bars" :label="t(`work.label.${reading}`)" :date="format.shortDay" :format="short" :unit="unit"><span>{{ t('today.thisWeek') }}</span></WeekBars>
  </section>
</template>
