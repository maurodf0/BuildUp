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
const ROWS = [4, 4, 3, 3, 3]
/** Arrivata al coach, ferma sul telefono, ancora da fare. */
const mark = (row: number, n: number) => row > 0 || n > done.value ? 'bg-(--empty)' : n > sent.value ? 'bg-ink' : 'bg-(--mark)'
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
  <div class="grid lg:grid-cols-[minmax(0,1fr)_23rem_minmax(0,1fr)] gap-x-16 gap-y-12 items-center">
    <div>
      <h2 class="title">Stacca la rete. Continua a registrare.</h2>
      <p class="mt-5 text-xl text-pretty">Chi alleni tocca una volta per ogni serie. Prova tu: togli la connessione, registra, chiudi l'app e riaprila.</p>
      <div class="mt-8 flex flex-wrap gap-3">
        <button type="button" role="switch" :aria-checked="online" class="pill pill-quiet min-h-12 px-5" @click="online = !online"><LineIcon :name="online ? 'wifi' : 'wifi-off'" />{{ online ? 'Stacca la rete' : 'Riattacca la rete' }}</button>
        <button type="button" class="pill pill-quiet min-h-12 px-5" @click="open = !open"><LineIcon name="phone" />{{ open ? 'Chiudi l\'app' : 'Riapri l\'app' }}</button>
      </div>
    </div>

    <div class="w-full max-w-[23rem] mx-auto rounded-[2.25rem] border border-line bg-panel overflow-hidden min-h-[32rem] flex flex-col shadow-[0_30px_60px_-30px_rgb(0_0_0/0.35)]">
      <button v-if="!open" type="button" class="flex-1 grid place-content-center justify-items-center gap-3 text-center p-8" @click="open = true">
        <svg viewBox="0 0 24 24" class="size-20" aria-hidden="true"><rect width="24" height="24" rx="6" fill="var(--tone)" /><g fill="#fff"><rect x="4" y="5.5" width="16" height="3.4" rx="1.7" /><rect x="4" y="10.3" width="11" height="3.4" rx="1.7" /><rect x="4" y="15.1" width="6" height="3.4" rx="1.7" /></g></svg>
        <span class="font-bold text-ink text-lg">App chiusa a metà allenamento</span><span>Toccala per riaprirla</span>
      </button>
      <template v-else>
        <div class="p-6 flex-1">
          <p class="flex items-center gap-1.5 text-sm font-medium" role="status"><LineIcon name="check" class="size-4" />{{ state }}<template v-if="waiting && !sending">, {{ waiting }} da inviare</template></p>
          <h3 class="mt-3 text-2xl font-bold tracking-tight text-ink">Panca piana con bilanciere</h3>
          <table class="num mt-4 w-full text-left">
            <thead class="text-sm text-quiet"><tr><th class="font-normal py-1 w-12">Serie</th><th class="font-normal">Precedente</th><th class="font-normal">Oggi</th><th class="w-6"><span class="sr-only">Stato</span></th></tr></thead>
            <tbody><tr v-for="(s, i) in SETS" :key="i" class="h-12 text-lg border-t border-line"><td class="text-ink">{{ i + 1 }}</td><td class="text-quiet">{{ s.before }}</td><td class="text-ink" :class="i <= done ? 'font-bold' : ''">{{ i <= done ? s.now : '-' }}</td><td><LineIcon v-if="i < done" name="check" :class="i < sent ? 'text-(--mark)' : 'text-ink'" /></td></tr></tbody>
          </table>
        </div>
        <p v-if="left" class="num flex items-baseline gap-3 px-6 py-3 bg-soft text-ink"><strong class="text-2xl">{{ formatClock(left * 1000) }}</strong>Recupero</p>
        <div class="p-4">
          <button v-if="done < SETS.length" type="button" class="num pill pill-main w-full" @click="register">Registra serie {{ done + 1 }}</button>
          <button v-else type="button" class="pill w-full bg-soft text-ink" @click="restart">Ricomincia la prova</button>
        </div>
      </template>
    </div>

    <div>
      <h3 class="text-xl font-bold text-ink">Intanto, sul tuo pannello</h3>
      <p class="num mt-1 text-lg" aria-live="polite">{{ sent }} serie su 17 arrivate</p>
      <div class="mt-6 space-y-2" aria-hidden="true"><div v-for="(sets, r) in ROWS" :key="r" class="flex gap-1.5" :style="{ width: `${[92, 100, 84, 72, 58][r]}%` }"><span v-for="n in sets" :key="n" class="flex-1 h-5 rounded-full transition-colors duration-200" :class="mark(r, n)" /></div></div>
      <ul class="mt-6 space-y-1.5"><li class="flex items-center gap-2.5"><span class="w-5 h-2.5 rounded-full bg-(--mark)" />Arrivata a te</li><li class="flex items-center gap-2.5"><span class="w-5 h-2.5 rounded-full bg-ink" />Al sicuro sul telefono</li><li class="flex items-center gap-2.5"><span class="w-5 h-2.5 rounded-full bg-(--empty)" />Da fare</li></ul>
    </div>
  </div>
</template>
