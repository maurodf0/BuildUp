<script setup lang="ts">
/** Dodici settimane d'esempio. Il visitatore le scorre e vede che cosa parte, e che cosa resta da fare al coach. */
const WEEKS = 12
const PROGRAMS = [{ name: 'Base', from: 1, to: 4 }, { name: 'Forza', from: 5, to: 8 }, { name: 'Intensità', from: 9, to: 12 }] as const
const isCheck = (w: number) => w % 2 === 0
const week = ref(1)
const at = computed(() => PROGRAMS.findIndex(p => week.value <= p.to))
const events = computed(() => {
  const program = PROGRAMS[at.value]!
  const before = PROGRAMS[at.value - 1]
  return [
    ...week.value === program.from ? [before ? `Parte la scheda ${program.name}, al posto di ${before.name}.` : `Parte la scheda ${program.name}, con 3 allenamenti a settimana e 8.000 passi al giorno.`] : [],
    ...isCheck(week.value) ? ['Arriva il check, con sette giorni per compilarlo.'] : [],
    ...week.value !== program.from && !isCheck(week.value) ? [`Continua la scheda ${program.name}. Non parte nulla di nuovo.`] : [],
  ]
})
</script>

<template>
  <div>
    <div class="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-x-16 gap-y-3 content-start items-start min-h-44 lg:min-h-28">
      <p class="text-4xl md:text-5xl font-bold tracking-tight text-ink tabular-nums">Settimana {{ week }}</p>
      <ul aria-live="polite" class="space-y-1.5 text-xl md:text-2xl font-medium text-ink"><li v-for="e in events" :key="e" class="text-pretty">{{ e }}</li></ul>
    </div>
    <label class="mt-4 block"><span class="sr-only">Settimana del percorso</span><input v-model.number="week" type="range" min="1" :max="WEEKS" step="1" :aria-valuetext="`Settimana ${week} di ${WEEKS}. ${events.join(' ')}`" class="path-range"></label>
    <div aria-hidden="true" class="path-line">
      <div class="grid grid-cols-3 gap-1">
        <span v-for="(p, i) in PROGRAMS" :key="p.name" class="h-14 flex items-center px-3 sm:px-5 rounded-xl font-bold transition-colors duration-150" :class="i === at ? 'bg-(--tone) text-white' : 'bg-page text-ink'">{{ p.name }}</span>
      </div>
      <div class="mt-2 grid grid-cols-12 text-center text-sm tabular-nums">
        <span v-for="w in WEEKS" :key="w" class="flex flex-col items-center gap-1.5 py-1" :class="w === week ? 'font-bold text-ink' : ''">{{ w }}<LineIcon v-if="isCheck(w)" name="check" class="size-5" /></span>
      </div>
    </div>
    <p class="mt-4 text-sm text-quiet">Il segno di spunta è un check. Percorso di esempio.</p>
  </div>
</template>

<style scoped>
/* Il cursore sta al centro della sua settimana: i margini valgono mezza colonna meno mezzo cursore. */
.path-range { display: block; width: calc(100% - 100% / 12 + 2rem); margin-inline: calc(100% / 24 - 1rem); height: 3rem; appearance: none; background: none; cursor: pointer; }
.path-range::-webkit-slider-runnable-track { height: 0.25rem; border-radius: 1rem; background: var(--ui-border); }
.path-range::-moz-range-track { height: 0.25rem; border-radius: 1rem; background: var(--ui-border); }
.path-range::-webkit-slider-thumb { appearance: none; width: 2rem; height: 2rem; margin-top: -0.875rem; border-radius: 50%; background: var(--tone); border: 4px solid #fff; box-shadow: 0 0 0 1px var(--ui-border), 0 3px 10px rgb(0 0 0 / 0.2); }
.path-range::-moz-range-thumb { width: 1.5rem; height: 1.5rem; border-radius: 50%; background: var(--tone); border: 4px solid #fff; box-shadow: 0 0 0 1px var(--ui-border), 0 3px 10px rgb(0 0 0 / 0.2); }
.path-range:focus-visible { outline: 3px solid var(--tone); outline-offset: 2px; border-radius: 1rem; }
</style>
