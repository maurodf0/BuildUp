<script setup lang="ts">
const { company } = useRuntimeConfig().public
const { signIn } = useSignUp()
</script>

<template>
  <footer data-tone="3" class="bg-(--tone-deep) text-white">
    <div class="wrap py-10 flex flex-wrap items-center gap-x-8 gap-y-3">
      <BrandMark />
      <ul class="flex flex-wrap gap-x-6 sm:ml-auto [&_a]:inline-flex [&_a]:items-center [&_a]:min-h-11 [&_a:hover]:underline [&_a]:underline-offset-4 [&_a]:outline-white">
        <li><a :href="signIn">Accedi</a></li><li><NuxtLink to="/privacy">Privacy</NuxtLink></li><li><NuxtLink to="/elimina-account">Eliminare l'account</NuxtLink></li>
        <li v-if="company.email"><a :href="`mailto:${company.email}`">{{ company.email }}</a></li>
      </ul>
      <p v-if="company.name" class="w-full text-sm">{{ company.name }}, {{ company.address }}</p>
    </div>
  </footer>
</template>
