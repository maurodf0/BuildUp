<script setup lang="ts">
/** Totali settimanali. L'ultima barra è la settimana in corso. */
const props = defineProps<{ bars: { at: number, value: number }[], label: string, date: (at: number) => string, unit?: string, /** Cifra breve sopra la barra, se quella intera non ci sta. */ format?: (value: number) => string }>()
const top = computed(() => Math.max(1, ...props.bars.map(b => b.value)))
</script>

<template>
  <figure class="relative">
    <figcaption class="mb-3 font-medium text-highlighted">{{ label }}</figcaption>
    <div class="flex items-end gap-1.5 h-32" aria-hidden="true">
      <div v-for="(b, i) in bars" :key="b.at" class="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1" :title="`${date(b.at)}: ${b.value} ${unit ?? ''}`">
        <span class="num text-xs" :class="b.value ? 'text-toned' : 'text-transparent'">{{ format ? format(b.value) : b.value }}</span>
        <span class="w-full max-w-10 rounded-t-[4px]" :class="b.value ? i === bars.length - 1 ? 'tone-button' : 'bg-(--ui-primary) opacity-55' : 'bg-accented'" :style="{ height: b.value ? `${b.value / top * 78}%` : '2px' }" />
      </div>
    </div>
    <div class="mt-1.5 flex justify-between text-xs text-muted" aria-hidden="true"><span>{{ date(bars[0]!.at) }}</span><slot /></div>
    <!-- Una tabella ignora l'altezza di sr-only: senza il contenitore allungherebbe la pagina di una riga per valore. -->
    <div class="sr-only"><table><caption>{{ label }}</caption><tbody><tr v-for="b in bars" :key="b.at"><th scope="row">{{ date(b.at) }}</th><td>{{ b.value }} {{ unit }}</td></tr></tbody></table></div>
  </figure>
</template>
