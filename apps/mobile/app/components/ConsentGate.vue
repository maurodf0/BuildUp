<script setup lang="ts">
/** Dati sulla salute e foto: si chiede prima, spiegando a cosa servono e come ritirare il consenso. */
const props = defineProps<{ kind: 'health' | 'photos' | 'import' }>()
const emit = defineEmits<{ granted: [] }>()
const { granted, busy, error, set } = useConsent(props.kind)
async function accept() { if (await set(true)) emit('granted') }
</script>

<template>
  <slot v-if="granted" />
  <section v-else class="py-6">
    <h2 class="text-xl font-semibold text-highlighted">{{ $t(`consent.${kind}.title`) }}</h2>
    <p class="mt-2 text-toned text-pretty">{{ $t(`consent.${kind}.text`) }}</p>
    <p class="mt-2 text-toned text-pretty">{{ $t('consent.withdraw') }}</p>
    <p v-if="error" role="alert" class="mt-3 text-error">{{ error }}</p>
    <UButton class="mt-5" size="xl" block :loading="busy" :label="$t('consent.accept')" @click="accept" />
  </section>
</template>
