<script setup lang="ts">
import type { Brand } from '@buildup/shared'

/** Testata nel colore del giorno. */
defineProps<{ title: string, brand?: Brand | null }>()

useLightBars()
</script>

<template>
  <header class="tone-field text-white">
    <div class="mx-auto max-w-xl px-5 pt-[calc(var(--inset-top)+2rem)] pb-20">
      <p v-if="brand" class="mb-5 flex items-center gap-3 text-lg font-semibold"><img v-if="brand.logo" :src="brand.logo" alt="" class="h-11 max-w-36 object-contain rounded-xl bg-white p-1.5">{{ brand.name }}</p>
      <slot name="before" />
      <h1 class="text-5xl font-bold tracking-tight mb-2">{{ title }}</h1>
      <slot />
    </div>
  </header>
</template>
