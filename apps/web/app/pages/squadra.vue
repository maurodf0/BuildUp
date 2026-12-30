<script setup lang="ts">
definePageMeta({ layout: 'plain' })
const { t } = useI18n()
const { me, refresh, signOut } = useMe()
const { message } = useErrors()
const route = useRoute()
// Il codice sta dopo il cancelletto: non arriva nei log del server né ai siti collegati.
const code = route.hash.slice(1).toUpperCase()
const { data, error, status } = useAsyncData('team-invite', () => $fetch<{ studio: string, name: string }>('/api/v1/team/lookup', { method: 'POST', body: { code } }))
/** Chi ha già uno studio, o è cliente, deve usare un altro account: lo si dice prima, non dopo. */
const taken = computed(() => me.value?.coach ? 'coach' : me.value?.client ? 'client' : undefined)
const failure = ref('')
const busy = ref(false)
async function accept() {
  busy.value = true
  failure.value = ''
  try {
    await $fetch('/api/v1/team/accept', { method: 'POST', body: { code } })
    clearNuxtData()
    await refresh()
    await navigateTo('/')
  }
  catch (e) { failure.value = message(e) }
  finally { busy.value = false }
}
const access = (nuovo?: '1') => ({ path: '/accesso', query: { ...nuovo ? { nuovo } : {}, poi: `/squadra#${code}` } })
</script>

<template>
  <div>
    <template v-if="data">
      <h1 class="text-3xl font-bold tracking-tight text-highlighted">{{ t('team.joinTitle', { studio: data.studio }) }}</h1>
      <p class="mt-3 text-muted text-pretty">{{ t('team.joinText') }}</p>
      <template v-if="taken">
        <p class="mt-6 font-medium text-highlighted text-pretty">{{ t(`team.taken.${taken}`, { email: me!.user.email }) }}</p>
        <UButton class="mt-4" variant="outline" color="neutral" block size="lg" @click="signOut">{{ t('account.signOut') }}</UButton>
      </template>
      <template v-else-if="me">
        <UButton class="mt-7" size="lg" block :loading="busy" @click="accept">{{ t('team.join') }}</UButton>
        <p class="mt-3 text-sm text-muted">{{ t('team.joinAs', { email: me.user.email }) }}</p>
      </template>
      <div v-else class="mt-7 space-y-3">
        <UButton size="lg" block :to="access('1')">{{ t('access.signUp') }}</UButton>
        <UButton size="lg" block variant="outline" color="neutral" :to="access()">{{ t('team.haveAccount') }}</UButton>
      </div>
      <p v-if="failure" role="alert" class="mt-4 text-error font-medium">{{ failure }}</p>
    </template>
    <template v-else-if="error">
      <h1 class="text-3xl font-bold tracking-tight text-highlighted">{{ t('invite.badTitle') }}</h1>
      <p role="alert" class="mt-3 text-muted">{{ message(error) }}</p>
    </template>
    <USkeleton v-else-if="status === 'pending'" class="h-48" />
  </div>
</template>
