<script setup lang="ts">
import type { ConsentKind } from '@buildup/shared'

/** Dati sulla salute e foto: si chiede prima, spiegando a cosa servono e come ritirare il consenso. */
const props = defineProps<{ kind: ConsentKind, /** Serve il consenso al testo più recente. */ current?: boolean, /** Basta un testo da questa versione in poi. */ since?: string }>()
const emit = defineEmits<{ granted: [] }>()
const account = useAccountStore()
const { granted, current: latest, busy, error, set } = useConsent(props.kind, props.since)
const open = computed(() => props.current ? latest.value : granted.value)
async function accept() { if (await set(true)) emit('granted') }
</script>

<template>
  <slot v-if="open" />
  <section v-else class="py-6">
    <h2 class="text-xl font-semibold text-highlighted">{{ $t(`consent.${kind}.title`) }}</h2>
    <p v-if="granted" class="mt-2 font-medium text-highlighted text-pretty">{{ $t('consent.again') }}</p>
    <p class="mt-2 text-toned text-pretty">{{ $t(account.solo ? `solo.consent.${kind}` : `consent.${kind}.text`) }}</p>
    <p class="mt-2 text-toned text-pretty">{{ $t('consent.withdraw') }}</p>
    <p v-if="error" role="alert" class="mt-3 text-error">{{ error }}</p>
    <UButton class="mt-5" size="xl" block :loading="busy" :label="$t('consent.accept')" @click="accept" />
  </section>
</template>
