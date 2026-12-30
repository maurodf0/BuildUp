<script setup lang="ts">
/** Il marchio del coach nell'app, da provare: gli stessi colori che si scelgono nel pannello. */
const COLORS = ['Cobalto', 'Magenta', 'Petrolio', 'Rame', 'Oceano']
const name = ref('')
const tone = ref(2)
const shown = computed(() => name.value.trim() || 'Il tuo studio')
const initial = computed(() => shown.value[0]!.toUpperCase())
const BARS = [[3, 62], [3, 62], [3, 78], [3, 78], [3, 100], [2, 58]] as const
const ROWS = [['Squat con bilanciere', '4 × 6'], ['Panca piana con bilanciere', '4 × 8'], ['Rematore con bilanciere', '3 × 10']] as const
</script>

<template>
  <div class="grid items-center gap-x-20 gap-y-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
    <div>
      <h2 class="title">Nell'app c'è il tuo nome.</h2>
      <p class="mt-5 text-xl text-pretty max-w-[34rem]">Chi alleni vede te ogni volta che la apre: nome, logo, colore e contatti. Provalo.</p>
      <label for="studio" class="mt-9 block font-semibold text-ink">Il nome del tuo studio</label>
      <input id="studio" v-model="name" type="text" maxlength="22" autocomplete="organization" placeholder="Il tuo studio" class="mt-2 h-14 w-full max-w-[26rem] rounded-full border border-quiet bg-page px-6 text-lg font-medium text-ink placeholder:text-quiet">
      <fieldset class="mt-7">
        <legend class="font-semibold text-ink">Il colore</legend>
        <div class="mt-2 flex flex-wrap gap-2">
          <label v-for="(c, i) in COLORS" :key="c" :data-tone="i" class="relative size-14 cursor-pointer rounded-full tone-button grid place-items-center text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-4 has-focus-visible:outline-(--mark)">
            <input v-model="tone" type="radio" name="colore" :value="i" class="absolute inset-0 opacity-0 cursor-pointer" :aria-label="c"><LineIcon v-if="tone === i" name="check" />
          </label>
        </div>
      </fieldset>
      <p class="mt-8 text-quiet max-w-[34rem] text-pretty">Logo e colore fanno parte del piano Studio. Icona e nome nello store restano BUILDUP.</p>
    </div>
    <div class="device light mx-auto w-full max-w-[21rem]" :data-tone="tone" role="img" :aria-label="`L'app con il marchio ${shown}, colore ${COLORS[tone]}`">
      <div class="flex h-[39rem] flex-col bg-(--ui-bg) text-(--ui-text)" aria-hidden="true">
        <div class="tone-field px-6 pt-8 pb-20 text-white transition-colors duration-200">
          <p class="flex items-center gap-3 text-lg font-semibold"><span class="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-2xl font-extrabold text-(--tone-deep)">{{ initial }}</span><span class="truncate">{{ shown }}</span></p>
          <p class="mt-6 text-4xl font-bold tracking-tight">Corpo intero A</p>
          <p class="mt-1">6 esercizi, 17 serie, circa 45 min</p>
          <div class="mt-6 space-y-1.5"><div v-for="([n, w], r) in BARS" :key="r" class="flex gap-1" :style="{ width: `${w}%` }"><span v-for="x in n" :key="x" class="h-2.5 flex-1 rounded-full bg-white" :class="{ 'opacity-30': r > 1 }" /></div></div>
        </div>
        <div class="-mt-4 flex-1 px-6"><p v-for="[exercise, target] in ROWS" :key="exercise" class="flex justify-between gap-4 border-b border-(--ui-border) py-3 font-semibold text-(--ui-text-highlighted)"><span>{{ exercise }}</span><span class="shrink-0">{{ target }}</span></p></div>
        <p class="tone-button mx-5 mb-6 grid h-14 place-items-center rounded-full text-lg font-semibold text-white">Inizia allenamento</p>
      </div>
    </div>
  </div>
</template>
