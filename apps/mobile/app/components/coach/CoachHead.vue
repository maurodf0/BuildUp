<script setup lang="ts">
/** Testata delle pagine interne: indietro, titolo e poco altro. */
defineProps<{ title: string, back: string }>()
const { t } = useI18n()
useLightBars()
</script>

<template>
  <header class="tone-field text-white">
    <div class="mx-auto max-w-xl px-5 pt-[calc(var(--inset-top)+0.5rem)] pb-14">
      <div class="flex items-center justify-between -mx-3">
        <NuxtLink :to="back" replace class="size-12 grid place-items-center rounded-full active:bg-white/15 focus-visible:outline-white" :aria-label="t('access.back')"><UIcon name="i-lucide-arrow-left" class="size-6" /></NuxtLink>
        <slot name="actions" />
      </div>
      <h1 class="mt-2 text-4xl font-bold tracking-tight text-balance">{{ title }}</h1>
      <slot />
    </div>
  </header>
</template>
