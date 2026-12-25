<script setup lang="ts">
import { formatClock } from '@buildup/shared'

/** Simulazione dichiarata del flusso reale: prima il telefono, poi il server, ognuna una volta sola. */
const SETS = [{ before: '60 × 8', now: '62,5 × 8' }, { before: '60 × 8', now: '62,5 × 8' }, { before: '60 × 7', now: '62,5 × 7' }, { before: '60 × 6', now: '62,5 × 6' }]
const online = ref(true)
const done = ref(1)
const sent = ref(1)
const sending = ref(false)
const open = ref(true)
const left = ref(0)
const waiting = computed(() => done.value - sent.value)
const state = computed(() => !waiting.value ? 'Sincronizzato' : sending.value ? 'In sincronizzazione' : 'Salvato sul telefono')
const day = { blocks: [[4, 8], [4, 8], [3, 10], [3, 12], [3, 12]].map(([sets, max], i) => ({ id: String(i), restSeconds: 90, slots: [{ id: String(i), exerciseId: '', sets: sets!, target: { min: max!, max: max! }, alternatives: [] }] })) }
let timer: ReturnType<typeof setTimeout> | undefined
let clock: ReturnType<typeof setInterval> | undefined
let endsAt = 0
onBeforeUnmount(() => { clearTimeout(timer); clearInterval(clock) })
function send() {
  clearTimeout(timer)
  if (!online.value || !waiting.value) { sending.value = false; return }
  sending.value = true
  timer = setTimeout(() => { sent.value = done.value; sending.value = false }, 700)
}
function register() {
  done.value++
  endsAt = Date.now() + 90_000
  const tick = () => { left.value = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)); if (!left.value) clearInterval(clock) }
  clearInterval(clock)
  tick()
  clock = setInterval(tick, 500)
  send()
}
function restart() {
  done.value = sent.value = 1
  left.value = 0
  clearInterval(clock)
}
watch(online, send)
</script>

<template>
  <div class="grid lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] gap-10 lg:gap-20 items-start">
    <div>
      <div class="flex flex-wrap gap-2 mb-4">
        <button type="button" role="switch" :aria-checked="online" class="pill min-h-12 px-5 text-base" :class="online ? 'bg-white/15 hover:bg-white/25' : 'pill-light'" @click="online = !online"><LineIcon :name="online ? 'wifi' : 'wifi-off'" />{{ online ? 'Stacca la rete' : 'Riattacca la rete' }}</button>
        <button type="button" class="pill min-h-12 px-5 text-base bg-white/15 hover:bg-white/25" @click="open = !open"><LineIcon name="phone" />{{ open ? 'Chiudi l\'app' : 'Riapri l\'app' }}</button>
      </div>
      <div class="rounded-[2rem] bg-page text-body overflow-hidden min-h-[31rem] flex flex-col">
        <button v-if="!open" type="button" class="flex-1 grid place-content-center justify-items-center gap-3 text-center p-8" @click="open = true">
          <svg viewBox="0 0 24 24" class="size-20" aria-hidden="true"><rect width="24" height="24" rx="6" fill="var(--tone)" /><g fill="#fff"><rect x="4" y="5.5" width="16" height="3.4" rx="1.7" /><rect x="4" y="10.3" width="11" height="3.4" rx="1.7" /><rect x="4" y="15.1" width="6" height="3.4" rx="1.7" /></g></svg>
          <span class="font-bold text-ink text-lg">App chiusa a metà allenamento</span><span>Toccala per riaprirla</span>
        </button>
        <template v-else>
          <div class="p-6 flex-1">
            <p class="flex items-center gap-1.5 text-sm font-medium" role="status"><LineIcon name="check" :class="waiting ? 'text-quiet' : 'text-(--done)'" class="size-4" />{{ state }}<template v-if="waiting && !sending">, {{ waiting }} da inviare</template></p>
            <h3 class="mt-3 text-2xl font-bold tracking-tight text-ink">Panca piana con bilanciere</h3>
            <table class="num mt-4 w-full text-left">
              <thead class="text-sm text-quiet"><tr><th class="font-normal py-1 w-12">Serie</th><th class="font-normal">Precedente</th><th class="font-normal">Oggi</th><th class="w-6"><span class="sr-only">Stato</span></th></tr></thead>
              <tbody><tr v-for="(s, i) in SETS" :key="i" class="h-12 text-lg" :class="i === done ? 'text-(--selected-text) font-bold' : 'text-ink'"><td>{{ i + 1 }}</td><td class="text-quiet font-normal">{{ s.before }}</td><td class="font-semibold">{{ i <= done ? s.now : '-' }}</td><td><LineIcon v-if="i < done" name="check" class="text-(--done)" /></td></tr></tbody>
            </table>
          </div>
          <p v-if="left" class="num flex items-baseline gap-3 px-6 py-3 text-(--rest-text)" style="background: var(--rest-fill)"><strong class="text-2xl">{{ formatClock(left * 1000) }}</strong>Recupero</p>
          <div class="p-4 bg-panel">
            <button v-if="done < SETS.length" type="button" class="num pill w-full tone-button text-white focus-visible:outline-(--tone)" @click="register">Registra serie {{ done + 1 }}</button>
            <button v-else type="button" class="pill w-full bg-soft text-ink focus-visible:outline-(--tone)" @click="restart">Ricomincia la prova</button>
          </div>
        </template>
      </div>
    </div>

    <div class="lg:pt-16">
      <h3 class="text-2xl font-bold">Intanto, sul tuo pannello</h3>
      <p class="num mt-1 text-lg" aria-live="polite">{{ sent }} serie su 17 arrivate<template v-if="!online && waiting">. Le altre sono al sicuro sul telefono.</template></p>
      <WorkoutStack class="stack-large mt-6" :day="day" :done="{ 0: sent }" />
      <ul class="mt-10 space-y-5 text-lg max-w-xl">
        <li><strong class="block">Prima il telefono, poi la rete.</strong>Ogni serie è salvata nel momento in cui la tocchi.</li>
        <li><strong class="block">Arriva una volta sola.</strong>Se la risposta si perde per strada, l'app riprova senza creare doppioni.</li>
        <li><strong class="block">Riparte da dov'era.</strong>App chiusa, batteria finita: stesso esercizio, stessa serie, recupero ancora giusto.</li>
      </ul>
      <p class="mt-6 text-sm">Questa è una simulazione con dati di esempio.</p>
    </div>
  </div>
</template>
