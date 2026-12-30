<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()
const items = computed(() => [{ to: '/clienti', label: t('groups.people') }, { to: '/gruppi', label: t('nav.groups') }, { to: '/aderenza', label: t('adherence.title') }])
</script>

<template>
  <nav :aria-label="t('groups.tabs')" class="flex gap-1.5 mb-5">
    <NuxtLink
      v-for="i in items" :key="i.to" :to="i.to" :aria-current="route.path === i.to ? 'page' : undefined"
      class="h-10 px-4 inline-flex items-center rounded-full font-medium transition-colors duration-100" :class="route.path === i.to ? 'tone-button text-white' : 'text-toned hover:bg-muted'"
    >
      {{ i.label }}
    </NuxtLink>
  </nav>
</template>
