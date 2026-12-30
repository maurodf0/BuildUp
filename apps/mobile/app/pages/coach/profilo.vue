<script setup lang="ts">
const { t } = useI18n()
const account = useAccountStore()
useTone(() => undefined)
onMounted(account.refreshCoach)
const busy = ref(false)
const gone = () => navigateTo('/accesso', { replace: true })
async function leave() {
  busy.value = true
  await account.signOut()
  await gone()
}
const h2 = 'text-xl font-semibold text-highlighted'
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="account.user?.name ?? ''"><p class="text-lg">{{ account.coach?.name }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-10 -mt-6 space-y-9">
      <section aria-labelledby="panel">
        <h2 id="panel" :class="h2">{{ t('coach.panel') }}</h2>
        <p class="mt-1 text-lg text-toned text-pretty">{{ t('coach.panelText') }}</p>
        <p v-if="account.coach && !account.coach.writable" class="mt-3 font-medium text-highlighted text-pretty">{{ t('coach.readOnly') }}</p>
      </section>
      <section aria-labelledby="look"><h2 id="look" class="mb-3" :class="h2">{{ t('coach.look') }}</h2><ThemePicker /></section>
      <section aria-labelledby="privacy">
        <h2 id="privacy" class="mb-1" :class="h2">{{ t('profile.privacy') }}</h2>
        <p class="mb-2 text-toned text-pretty">{{ t('coach.memoryOnly') }}</p>
        <AccountActions :export-text="t('coach.exportText')" :delete-text="t(account.coach?.role === 'coach' ? 'coach.deleteMember' : 'coach.deleteOwner')" :gone="gone" />
      </section>
      <UButton size="xl" block variant="outline" color="neutral" :loading="busy" :label="t('profile.leave')" @click="leave" />
    </main>
  </div>
</template>
