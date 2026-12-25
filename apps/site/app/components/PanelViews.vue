<script setup lang="ts">
const VIEWS = [
  { id: 'oggi', title: 'Chi ha bisogno di te, oggi', text: 'Chi si è allenato, chi è fermo da una settimana, quale check aspetta risposta, quale scheda sta per finire.' },
  { id: 'editor', title: 'I risultati accanto alla riga', text: 'Mentre cambi il carico vedi cosa ha fatto l\'ultima volta. Tutto da tastiera: duplica, incolla, annulla.' },
  { id: 'cliente', title: 'Un cliente in una pagina', text: 'Scheda, storico, carichi, misure, check e le tue note private. Le note non le vede mai.' },
] as const
const shown = ref<typeof VIEWS[number]['id']>('oggi')
</script>

<template>
  <div class="grid xl:grid-cols-[21rem_minmax(0,1fr)] gap-x-14 gap-y-8 items-center">
    <div role="group" aria-label="Schermate del pannello" class="flex xl:flex-col gap-2 max-xl:overflow-x-auto max-xl:-mx-5 max-xl:px-5 max-xl:snap-x">
      <button v-for="v in VIEWS" :key="v.id" type="button" :aria-pressed="shown === v.id" class="text-left rounded-3xl p-5 max-xl:w-72 max-xl:shrink-0 snap-center transition-colors duration-150" :class="shown === v.id ? 'bg-(--selected)' : 'hover:bg-soft'" @click="shown = v.id">
        <span class="block text-xl font-bold leading-snug" :class="shown === v.id ? 'text-(--selected-text)' : 'text-ink'">{{ v.title }}</span><span class="block mt-1.5 text-body">{{ v.text }}</span>
      </button>
    </div>
    <div class="xl:-mr-[max(3rem,calc((100vw-84rem)/2+3rem))] overflow-hidden rounded-2xl xl:rounded-r-none border border-line shadow-[0_24px_48px_-20px_color-mix(in_oklab,var(--tone-deep)_45%,transparent)]">
      <picture v-for="v in VIEWS" v-show="shown === v.id" :key="v.id">
        <source :srcset="`/pannello/${v.id}-scuro.webp`" media="(prefers-color-scheme: dark)">
        <img :src="`/pannello/${v.id}-chiaro.webp`" width="1440" height="810" loading="lazy" decoding="async" class="block w-full h-auto max-md:w-[46rem] max-md:max-w-none" :alt="`Il pannello di BUILDUP: ${v.title.toLowerCase()}. Dati inventati.`">
      </picture>
    </div>
  </div>
</template>
