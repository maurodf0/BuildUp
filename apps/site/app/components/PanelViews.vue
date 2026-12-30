<script setup lang="ts">
const VIEWS = [
  { id: 'oggi', title: 'Chi ha bisogno di te, oggi', text: 'Chi si è allenato, chi è fermo da una settimana, quale check aspetta risposta, quale scheda sta per finire.' },
  { id: 'editor', title: 'I risultati accanto alla riga', text: 'Mentre cambi il carico vedi cosa ha fatto l\'ultima volta. Tutto da tastiera: duplica, incolla, annulla.' },
  { id: 'aderenza', title: 'Chi segue il piano, e chi no', text: 'Allenamenti fatti e saltati, calorie, check e abitudini. Settimana per settimana, senza fare conti.' },
  { id: 'cliente', title: 'Un cliente in una pagina', text: 'Ritmo, carichi, peso, calorie e check, con i segnali da guardare per primi. Le tue note private non le vede mai.' },
] as const
const shown = ref<typeof VIEWS[number]['id']>('oggi')
</script>

<template>
  <div>
    <div role="group" aria-label="Schermate del pannello" class="grid sm:grid-cols-2 lg:grid-cols-4 sm:gap-x-8">
      <button v-for="v in VIEWS" :key="v.id" type="button" :aria-pressed="shown === v.id" class="flex flex-col justify-start text-left border-t-2 py-5 transition-colors duration-150" :class="shown === v.id ? 'border-ink' : 'border-line hover:border-quiet'" @click="shown = v.id">
        <span class="block text-xl font-bold leading-snug" :class="shown === v.id ? 'text-ink' : 'text-quiet'">{{ v.title }}</span><span class="block mt-1.5" :class="{ 'text-quiet': shown !== v.id }">{{ v.text }}</span>
      </button>
    </div>
    <div class="mt-6 overflow-hidden rounded-2xl border border-line">
      <picture v-for="v in VIEWS" v-show="shown === v.id" :key="v.id">
        <source :srcset="`/pannello/${v.id}-scuro.webp`" media="(prefers-color-scheme: dark)">
        <img :src="`/pannello/${v.id}-chiaro.webp`" width="1440" height="810" loading="lazy" decoding="async" class="block w-full h-auto max-md:w-[46rem] max-md:max-w-none max-md:-ml-[7rem]" :alt="`Il pannello di BUILDUP: ${v.title.toLowerCase()}. Dati inventati.`">
      </picture>
    </div>
  </div>
</template>
