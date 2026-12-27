<script setup lang="ts">
import type { Brand, Day } from '@buildup/shared'
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'

/** Testata nel colore del giorno, con la pila di serie come copertina. */
defineProps<{ title: string, day?: Day, done: Record<string, number>, brand?: Brand | null }>()

// Sul campo colorato orologio e batteria del telefono devono restare chiari.
const native = Capacitor.isNativePlatform()
onMounted(() => { if (native) void SystemBars.setStyle({ style: SystemBarsStyle.Dark }) })
onBeforeUnmount(() => { if (native) void SystemBars.setStyle({ style: SystemBarsStyle.Default }) })
</script>

<template>
  <header class="tone-field text-white">
    <div class="mx-auto max-w-xl px-5 pt-[calc(var(--inset-top)+2rem)] pb-20">
      <p v-if="brand" class="mb-5 flex items-center gap-3 text-lg font-semibold"><img v-if="brand.logo" :src="brand.logo" alt="" class="h-11 max-w-36 object-contain rounded-xl bg-white p-1.5">{{ brand.name }}</p>
      <h1 class="text-5xl font-bold tracking-tight mb-2">{{ title }}</h1>
      <slot />
      <WorkoutStack v-if="day" class="mt-6" :day="day" :done="done" />
    </div>
  </header>
</template>
