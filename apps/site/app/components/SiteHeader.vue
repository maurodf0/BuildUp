<template>
  <header class="sticky top-0 z-40 bg-page border-b border-line">
    <div class="wrap flex items-center gap-8 h-18">
      <NuxtLink to="/" class="flex rounded-lg text-ink" aria-label="BUILDUP, pagina iniziale"><BrandMark /></NuxtLink>
      <slot />
    </div>
  </header>
</template>
