<script setup lang="ts">
import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'

/** Testata piena: cobalto per ciò che resta da fare, verde per ciò che è fatto. */
defineProps<{ tone: 'action' | 'done', title: string }>()

// Sul campo colorato orologio e batteria del telefono devono restare chiari.
const native = Capacitor.isNativePlatform()
onMounted(() => { if (native) void SystemBars.setStyle({ style: SystemBarsStyle.Dark }) })
onBeforeUnmount(() => { if (native) void SystemBars.setStyle({ style: SystemBarsStyle.Default }) })
</script>

<template>
  <header class="text-white" :class="tone === 'done' ? 'bg-(--done-field)' : 'bg-(--action)'">
    <div class="mx-auto max-w-xl px-5 pt-[calc(var(--inset-top)+1.75rem)] pb-5">
      <h1 class="text-4xl font-semibold tracking-tight mb-2">{{ title }}</h1>
      <slot />
    </div>
  </header>
</template>
