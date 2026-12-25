<script setup lang="ts">
definePageMeta({ layout: 'plain' })
const { t } = useI18n()
const { me } = useMe()
const { message } = useErrors()
const token = useRoute().hash.slice(1)
const password = ref('')
const error = ref('')
const busy = ref(false)
const done = ref(false)
async function submit() {
  busy.value = true
  error.value = ''
  try {
    await $fetch('/api/auth/reset-password', { method: 'POST', body: { newPassword: password.value, token } })
    me.value = null
    clearNuxtData()
    done.value = true
  }
  catch (e) { error.value = message(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div>
    <h1 class="text-3xl font-bold tracking-tight text-highlighted">{{ t('access.resetTitle') }}</h1>
    <template v-if="done">
      <p role="status" class="mt-3 mb-7 text-lg">{{ t('access.resetDone') }}</p>
      <UButton size="lg" block to="/accesso">{{ t('access.signIn') }}</UButton>
    </template>
    <template v-else>
      <p class="mt-2 text-muted text-pretty">{{ t('access.resetText') }}</p>
      <form class="mt-7 space-y-4" @submit.prevent="submit">
        <UFormField :label="t('access.newPassword')" :help="t('access.passwordHelp')"><UInput v-model="password" class="w-full" type="password" required minlength="10" maxlength="128" autocomplete="new-password" /></UFormField>
        <p v-if="error" role="alert" class="text-error font-medium">{{ error }}</p>
        <UButton type="submit" size="lg" block :loading="busy">{{ t('access.resetAction') }}</UButton>
      </form>
    </template>
  </div>
</template>
