<script setup lang="ts">
/** Elenco di andamenti: si sceglie quale vedere in grande. */
defineProps<{ items: { id: string, label: string, value: string, detail: string, values: number[] }[] }>()
const chosen = defineModel<string>()
</script>

<template>
  <ul class="space-y-1">
    <li v-for="x in items" :key="x.id">
      <button type="button" :aria-pressed="x.id === chosen" class="-mx-3 w-[calc(100%+1.5rem)] px-3 py-2 min-h-18 flex items-center gap-4 text-left rounded-3xl transition-colors duration-100" :class="x.id === chosen ? 'bg-(--selected)' : 'active:bg-muted'" @click="chosen = x.id">
        <span class="flex-1 min-w-0"><span class="block font-semibold leading-snug text-highlighted">{{ x.label }}</span><span class="num block text-sm text-toned">{{ x.detail }}</span></span>
        <SparkLine v-if="x.values.length > 1" :values="x.values" class="shrink-0 max-[23rem]:hidden" />
        <span class="num shrink-0 min-w-16 text-right text-lg font-bold text-highlighted">{{ x.value }}</span>
      </button>
    </li>
  </ul>
</template>
