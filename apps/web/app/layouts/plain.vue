<template>
  <div class="min-h-dvh grid lg:grid-cols-[minmax(22rem,2fr)_3fr]">
    <aside class="tone-rail text-white hidden lg:flex flex-col justify-between p-10">
      <BrandMark />
      <SampleStack class="w-full max-w-md" />
      <p class="text-xl font-medium max-w-sm text-balance">{{ $t('brand.promise') }}</p>
    </aside>
    <main id="contenuto" class="flex flex-col justify-center px-5 py-10 tone-halo lg:bg-none">
      <div class="w-full max-w-sm mx-auto">
        <BrandMark class="lg:hidden mb-10 text-(--selected-text)" />
        <slot />
      </div>
    </main>
  </div>
</template>
