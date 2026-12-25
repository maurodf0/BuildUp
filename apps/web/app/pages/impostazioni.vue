<script setup lang="ts">
const { t } = useI18n()
const { me, signOut, refresh } = useMe()
const { date } = useWhen()
const { attempt } = useErrors()
const colorMode = useColorMode()
const busy = ref(false)
// Di ritorno dal pagamento lo stato può essere appena cambiato.
onMounted(() => refresh().catch(() => {}))
const coach = computed(() => me.value!.coach!)
const plan = computed(() => {
  const c = coach.value
  if (c.subscriptionStatus === 'active') return t('settings.active')
  if (c.subscriptionStatus === 'past_due') return t('settings.pastDue')
  if (!c.writable) return t('settings.expired')
  return t('settings.trial', { date: date(c.trialEndsAt) })
})
async function billing() {
  busy.value = true
  await attempt(async () => {
    const { url } = await $fetch<{ url: string }>('/api/v1/billing/checkout', { method: 'POST' })
    await navigateTo(url, { external: true })
  })
  busy.value = false
}
</script>

<template>
  <div class="px-5 md:px-8 xl:px-12 pb-12 max-w-3xl">
    <PageHead :title="t('nav.settings')" />
    <VerifyNotice class="mb-8" />
    <section class="pb-8 border-b border-default">
      <h2 class="text-lg font-semibold text-highlighted">{{ t('settings.subscription') }}</h2>
      <p class="mt-1 mb-4 text-muted max-w-prose">{{ plan }}</p>
      <UButton :loading="busy" @click="billing">{{ t(coach.subscriptionStatus && coach.subscriptionStatus !== 'canceled' ? 'settings.manage' : 'settings.subscribe') }}</UButton>
      <p class="mt-3 text-sm text-muted">{{ t('settings.clientsKeep') }}</p>
    </section>
    <section class="py-8 border-b border-default">
      <h2 class="text-lg font-semibold text-highlighted mb-3">{{ t('settings.appearance') }}</h2>
      <div role="group" :aria-label="t('settings.appearance')" class="inline-flex gap-1 p-1 rounded-full bg-muted">
        <button
          v-for="mode in ['system', 'light', 'dark'] as const" :key="mode" type="button" :aria-pressed="colorMode.preference === mode"
          class="min-h-9 px-4 rounded-full text-sm font-medium" :class="colorMode.preference === mode ? 'tone-button text-white' : 'text-toned'" @click="colorMode.preference = mode"
        >
          {{ t(`settings.${mode}`) }}
        </button>
      </div>
    </section>
    <section class="py-8">
      <h2 class="text-lg font-semibold text-highlighted">{{ t('settings.account') }}</h2>
      <p class="mt-1 mb-6 text-muted">{{ me?.user.name }}, {{ me?.user.email }}</p>
      <AccountDanger :delete-text="t('account.deleteCoach')" />
      <UButton class="mt-8 -ml-2" variant="ghost" color="neutral" icon="i-lucide-log-out" @click="signOut">{{ t('account.signOut') }}</UButton>
    </section>
  </div>
</template>
