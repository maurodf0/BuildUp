<script setup lang="ts">
import { circuitAt, circuitPhases, circuitSeconds, formatClock, roundsOf } from '@buildup/shared'
import { Capacitor } from '@capacitor/core'
import { Haptics, NotificationType } from '@capacitor/haptics'

/** Un blocco scandito dal tempo. Tutto si calcola dall'ora di partenza salvata: chiudere l'app non lo ferma. */
const store = useWorkoutStore()
const format = useFormat()
const { t } = useI18n()
const { wake, beep } = useBeep()
const describe = useCircuit()
const clock = useNow(200)
const block = computed(() => store.block!)
const run = computed(() => store.run)
const phases = computed(() => circuitPhases(block.value))
const elapsed = computed(() => run.value ? (run.value.pausedAt ?? clock.value) - run.value.startedAt : 0)
const now = computed(() => run.value ? circuitAt(phases.value, elapsed.value) : undefined)
const over = computed(() => !!run.value && !now.value)
const paused = computed(() => !!run.value?.pausedAt && !over.value)
const amrap = computed(() => block.value.timer?.kind === 'amrap')
const rounds = computed(() => roundsOf(block.value))
const nameOf = (slotId?: string) => { const slot = block.value.slots.find(s => s.id === slotId); return slot ? store.exerciseOf(slot).name : '' }
/** Fermi si legge nel colore del recupero, lo stesso che ha tra una serie e l'altra. */
const resting = computed(() => paused.value || now.value?.phase.kind === 'rest')
const share = computed(() => Math.min(1, Math.max(0, elapsed.value / 1000 / circuitSeconds(block.value))))
const following = computed(() => phases.value.slice((now.value?.index ?? 0) + 1).find(p => p.kind === 'work'))
const ready = computed(() => store.circuitReady(elapsed.value))
/** Cosa fare adesso, detto una volta sola a chi usa la voce: il conto alla rovescia no. */
const doing = computed(() => {
  if (over.value) return t('circuit.over')
  const phase = now.value?.phase
  if (!phase) return ''
  if (paused.value) return t('circuit.paused')
  return phase.kind === 'work' ? amrap.value ? t('circuit.go') : nameOf(phase.slotId) : t(phase.kind === 'rest' ? 'circuit.pause' : 'circuit.ready')
})

watch(() => paused.value ? undefined : now.value?.index, (index, before) => {
  if (before === undefined || paused.value || !run.value) return
  beep(true)
  if (Capacitor.isNativePlatform()) void Haptics.notification({ type: NotificationType.Success })
  if (index) store.renewCircuitAlerts(index)
})
watch(() => now.value?.left, (left) => { if (!paused.value && left !== undefined && left <= 3) beep() })
useAwake(() => !!run.value && !run.value.pausedAt && !over.value)
const start = () => { wake(); void store.startCircuit() }
const resume = () => { wake(); void store.resumeCircuit() }
</script>

<template>
  <div class="flex-1 min-h-0 flex flex-col">
    <main v-if="!run" class="flex-1 overflow-y-auto overscroll-contain">
      <div class="tone-cover text-white rounded-b-3xl">
        <div class="mx-auto max-w-xl px-5 pt-3 pb-5">
          <h1 class="text-[1.75rem] leading-tight font-bold tracking-tight">{{ t(`circuit.kind.${block.timer!.kind}`) }}</h1>
          <p class="num mt-1 text-lg font-medium text-pretty">{{ describe(block, 'short') }}</p>
          <p class="mt-1 text-pretty">{{ t(`circuit.how.${block.timer!.kind}`) }}</p>
        </div>
      </div>
      <ol class="mx-auto max-w-xl px-5 py-4">
        <li v-for="(slot, i) in block.slots" :key="slot.id" class="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 border-b border-default">
          <span class="num w-5 font-bold text-(--selected-text)">{{ i + 1 }}</span>
          <span class="flex-1 min-w-40"><span class="block text-lg leading-snug font-semibold text-highlighted">{{ store.exerciseOf(slot).name }}</span><span class="num block text-toned">{{ format.amount(slot, store.exerciseOf(slot)) }}</span><span v-if="slot.note" class="block text-pretty">{{ slot.note }}</span></span>
          <span v-if="store.exerciseOf(slot).loaded" class="ml-auto flex items-center">
            <button type="button" class="size-12 grid place-items-center rounded-full bg-muted active:bg-accented" :aria-label="t('circuit.less', { name: store.exerciseOf(slot).name })" @click="store.stepCircuitWeight(slot, -1)"><UIcon name="i-lucide-minus" class="size-5" /></button>
            <span class="num min-w-20 text-center text-lg font-semibold text-highlighted">{{ t('sets.kg', { n: format.decimal(store.circuitWeight(slot) ?? '0') }) }}</span>
            <button type="button" class="size-12 grid place-items-center rounded-full bg-muted active:bg-accented" :aria-label="t('circuit.more', { name: store.exerciseOf(slot).name })" @click="store.stepCircuitWeight(slot, 1)"><UIcon name="i-lucide-plus" class="size-5" /></button>
          </span>
        </li>
      </ol>
    </main>

    <main v-else class="flex-1 min-h-0 overflow-y-auto flex flex-col" :class="resting ? 'bg-(--rest) text-(--rest-text)' : 'tone-cover text-white'">
      <div class="flex-1 mx-auto w-full max-w-xl px-5 py-6 flex flex-col justify-center text-center">
        <p class="num text-lg font-semibold">{{ amrap ? t('circuit.laps', { n: store.laps }, store.laps) : now && now.phase.kind !== 'ready' ? t('circuit.round', { n: now.phase.round + 1, total: rounds }) : t(`circuit.kind.${block.timer!.kind}`) }}</p>
        <h1 class="mt-2 text-3xl leading-tight font-bold tracking-tight text-balance" aria-live="polite">{{ doing }}</h1>
        <p v-if="now" class="num my-3 text-[clamp(5rem,30vw,8.5rem)] leading-none font-bold tracking-tight" role="timer" data-testid="circuit-clock">{{ formatClock(now.left) }}</p>
        <div v-if="now" class="mx-auto mb-5 h-2.5 w-full max-w-72 overflow-hidden rounded-full bg-current/25" aria-hidden="true"><div class="h-full w-full origin-left rounded-full bg-current" :style="{ transform: `scaleX(${share})` }" /></div>
        <p v-if="over" class="mt-3 text-lg text-pretty">{{ amrap ? t('circuit.lapsDone', { n: store.laps }, store.laps) : t('circuit.overText') }}</p>
        <ul v-else-if="amrap" class="mx-auto text-left text-lg font-medium"><li v-for="slot in block.slots" :key="slot.id" class="num py-1">{{ store.exerciseOf(slot).name }}, {{ format.amount(slot, store.exerciseOf(slot)) }}</li></ul>
        <p v-else-if="following" class="text-lg">{{ t('circuit.next', { name: nameOf(following.slotId) }) }}</p>
      </div>
    </main>

    <footer class="bg-elevated border-t border-default">
      <div class="mx-auto max-w-xl px-5 pt-3 pb-[max(1rem,var(--inset-bottom))] space-y-2">
        <p v-if="store.saving === 'error'" role="alert" class="text-sm text-error">{{ t('save.retryHint') }}</p>
        <template v-if="!run">
          <UButton size="xl" block icon="i-lucide-play" :label="t('circuit.start')" @click="start" />
          <UButton v-if="store.afterBlock" size="xl" block variant="ghost" color="neutral" :label="t('circuit.skip')" @click="store.goTo(store.afterBlock.id)" />
        </template>
        <template v-else-if="paused || over">
          <UButton v-if="amrap" size="xl" block class="num" :label="t(store.laps ? 'circuit.close' : 'circuit.discard', { n: store.laps }, store.laps)" @click="store.closeCircuit" />
          <UButton v-else-if="ready.length" size="xl" block class="num" :label="t('circuit.register', { n: ready.length }, ready.length)" @click="store.closeCircuit" />
          <div class="flex gap-2">
            <UButton v-if="paused" size="xl" block variant="soft" icon="i-lucide-play" :label="t('circuit.resume')" @click="resume" />
            <UButton v-if="!amrap" size="xl" block variant="ghost" color="neutral" :label="t('circuit.discard')" @click="store.dropCircuit" />
          </div>
        </template>
        <template v-else>
          <UButton v-if="amrap && now?.phase.kind === 'work'" size="xl" block icon="i-lucide-check" :disabled="store.laps >= 20" :label="t('circuit.lap', { n: store.laps + 1 })" @click="store.lap" />
          <UButton size="xl" block variant="soft" icon="i-lucide-pause" :label="t('circuit.stop')" @click="store.pauseCircuit" />
        </template>
      </div>
    </footer>
  </div>
</template>
