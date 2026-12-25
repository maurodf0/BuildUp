<script setup lang="ts">
defineProps<{ title: string }>()
</script>

<template>
  <div class="min-h-dvh flex flex-col" data-tone="0">
    <header class="bg-(--tone) text-white"><div class="wrap flex items-center h-18"><NuxtLink to="/" class="flex focus-visible:outline-white rounded-lg" aria-label="BUILDUP, pagina iniziale"><BrandMark /></NuxtLink></div></header>
    <main class="flex-1 bg-page text-body"><div class="wrap py-14 md:py-20"><div class="max-w-[68ch] text-lg [&_h2]:mt-10 [&_h2]:mb-2 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-ink [&_p]:mb-3 [&_li]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:underline [&_a]:underline-offset-4 [&_a]:text-(--selected-text)"><h1 class="title text-ink mb-8">{{ title }}</h1><slot /></div></div></main>
    <SiteFooter />
  </div>
</template>
