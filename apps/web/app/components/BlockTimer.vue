<script setup lang="ts">
import { CIRCUITS, circuitSeconds, formatClock, parseRest, roundsOf } from '@buildup/shared'
import type { Block, Circuit } from '@buildup/shared'

/** Un blocco scandito dal tempo invece che dai recuperi. */
const props = defineProps<{ block: Block }>()
const emit = defineEmits<{ change: [timer: Circuit | undefined, rounds: number] }>()
const { t } = useI18n()
const timer = computed(() => props.block.timer)
const START: Record<Circuit['kind'], [Circuit, number]> = { interval: [{ kind: 'interval', work: 40, rest: 20 }, 4], emom: [{ kind: 'emom', every: 60 }, 10], amrap: [{ kind: 'amrap', seconds: 720 }, 1] }
function pick(kind: string) {
  if (kind === 'off') return emit('change', undefined, roundsOf(props.block))
  emit('change', ...START[kind as Circuit['kind']])
}
const bad = ref<string>()
/** "40", "1:30" oppure, per la durata totale, i minuti. */
function seconds(key: 'work' | 'rest' | 'every' | 'seconds', text: string, min: number, max: number) {
  const value = key === 'seconds' ? Math.round(Number(text.replace(',', '.')) * 60) : /^\d+$/.test(text.trim()) ? Number(text) : parseRest(text)
  const ok = value !== null && Number.isFinite(value) && value >= min && value <= max
  bad.value = ok ? undefined : key
  if (ok) emit('change', { ...timer.value!, [key]: value } as Circuit, roundsOf(props.block))
}
const rounds = (n: number) => { if (Number.isInteger(n) && n >= 1 && n <= 20) emit('change', timer.value, n) }
</script>

<template>
  <div>
    <h3 class="font-medium text-highlighted">{{ t('circuit.title') }}</h3>
    <p class="text-sm text-muted text-pretty">{{ t(`circuit.text.${timer?.kind ?? 'off'}`) }}</p>
    <div class="mt-2 grid grid-cols-2 gap-2">
      <USelect :model-value="timer?.kind ?? 'off'" :items="['off', ...CIRCUITS].map(k => ({ value: k, label: t(`circuit.kind.${k}`) }))" :aria-label="t('circuit.title')" class="col-span-2 w-full" @update:model-value="v => pick(String(v))" />
      <template v-if="timer">
        <template v-if="timer.kind === 'interval'">
          <UFormField :label="t('circuit.work')"><UInput :key="timer.work" :model-value="formatClock(timer.work)" class="num w-full" :color="bad === 'work' ? 'error' : 'primary'" :aria-invalid="bad === 'work' || undefined" @change="seconds('work', ($event.target as HTMLInputElement).value, 5, 3600)" /></UFormField>
          <UFormField :label="t('circuit.rest')"><UInput :key="timer.rest" :model-value="formatClock(timer.rest)" class="num w-full" :color="bad === 'rest' ? 'error' : 'primary'" :aria-invalid="bad === 'rest' || undefined" @change="seconds('rest', ($event.target as HTMLInputElement).value, 0, 600)" /></UFormField>
        </template>
        <UFormField v-else-if="timer.kind === 'emom'" :label="t('circuit.every')"><UInput :key="timer.every" :model-value="formatClock(timer.every)" class="num w-full" :color="bad === 'every' ? 'error' : 'primary'" :aria-invalid="bad === 'every' || undefined" @change="seconds('every', ($event.target as HTMLInputElement).value, 20, 600)" /></UFormField>
        <UFormField v-else :label="t('circuit.minutes')" class="col-span-2"><UInput :key="timer.seconds" :model-value="String(timer.seconds / 60)" inputmode="decimal" class="num w-full" :color="bad === 'seconds' ? 'error' : 'primary'" :aria-invalid="bad === 'seconds' || undefined" @change="seconds('seconds', ($event.target as HTMLInputElement).value, 60, 3600)" /></UFormField>
        <UFormField v-if="timer.kind !== 'amrap'" :label="t('circuit.rounds')" :class="{ 'col-span-2': timer.kind === 'interval' }"><UInput :model-value="roundsOf(block)" type="number" min="1" max="20" class="num w-full" @change="rounds(Number(($event.target as HTMLInputElement).value))" /></UFormField>
      </template>
    </div>
    <p v-if="bad" role="alert" class="mt-1 text-sm text-error">{{ t('circuit.invalid') }}</p>
    <p v-if="timer" class="num mt-2 text-sm text-toned">{{ t('circuit.total', { time: formatClock(circuitSeconds(block)) }) }}</p>
  </div>
</template>
