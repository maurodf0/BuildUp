<script setup lang="ts">
import { addDays, loadJump, loadWeeks, weekStart } from '@buildup/shared'

/** Carico di lavoro settimana per settimana. Lo sforzo è in RPE, così in tutte e tre le letture una barra più alta vuol dire più carico. */
const props = defineProps<{ sessions: ClientSession[] }>()
const { t } = useI18n()
const { number, shortDate } = useWhen()
const now = Date.now()
/** Il server manda gli ultimi 60 allenamenti: la settimana del più vecchio può essere incompleta, quindi non si mostra. */
const from = computed(() => props.sessions.length >= 60 ? addDays(weekStart(props.sessions.at(-1)!.startedAt), 7) : 0)
const weeks = computed(() => loadWeeks(props.sessions, 12, now).filter(w => w.at >= from.value))
const jump = computed(() => loadJump(weeks.value))
const READINGS = ['volume', 'sets', 'effort'] as const
const reading = ref<typeof READINGS[number]>('volume')
const valueOf = (w: (typeof weeks.value)[number]) => reading.value === 'effort' ? w.rir === null ? 0 : Math.round((10 - w.rir) * 10) / 10 : Math.round(w[reading.value])
const bars = computed(() => weeks.value.map(w => ({ at: w.at, value: valueOf(w) })))
const short = (v: number) => number(reading.value === 'volume' ? v / 1000 : v)
const shown = computed(() => weeks.value.some(w => w.workouts))
const unit = computed(() => ({ volume: 'kg', sets: t('load.unit.sets'), effort: 'RPE' })[reading.value])
</script>

<template>
  <section v-if="shown" aria-labelledby="load">
    <h2 id="load" class="text-lg font-semibold text-highlighted">{{ t('load.title') }}</h2>
    <p v-if="jump" role="status" class="num mt-2 flex gap-2.5 rounded-2xl bg-(--selected) px-4 py-3 text-highlighted text-pretty max-w-3xl"><UIcon name="i-lucide-trending-up" class="mt-0.5 size-5 shrink-0 text-(--selected-text)" /><span>{{ t(`load.jump.${jump.kind}`, { value: number(jump.value), usual: number(jump.usual), when: shortDate(jump.at) }) }} {{ t('load.jumpText') }}</span></p>
    <div role="group" :aria-label="t('load.reading')" class="mt-4 mb-4 inline-flex gap-1 p-1 rounded-full bg-muted">
      <button v-for="r in READINGS" :key="r" type="button" :aria-pressed="reading === r" class="min-h-9 px-4 rounded-full font-medium" :class="reading === r ? 'tone-button text-white' : 'text-toned hover:text-highlighted'" @click="reading = r">{{ t(`load.readings.${r}`) }}</button>
    </div>
    <p v-if="reading === 'effort' && !bars.some(b => b.value)" class="py-6 text-toned max-w-prose">{{ t('load.noEffort') }}</p>
    <WeekBars v-else class="max-w-3xl" :bars="bars" :label="t(`load.label.${reading}`)" :date="shortDate" :format="short" :unit="unit"><span>{{ t('overview.thisWeek') }}</span></WeekBars>
  </section>
</template>
