<script setup lang="ts">
definePageMeta({ layout: 'plain' })
const { t } = useI18n()
const { message } = useErrors()
const email = ref('')
const error = ref('')
const busy = ref(false)
const done = ref(false)
async function submit() {
  busy.value = true
  error.value = ''
  try {
    await $fetch('/api/auth/request-password-reset', { method: 'POST', body: { email: email.value } })
    done.value = true
  }
  catch (e) { error.value = message(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div>
    <h1 class="text-3xl font-bold tracking-tight text-highlighted">{{ t('access.forgotTitle') }}</h1>
    <p v-if="done" role="status" class="mt-3 text-lg text-pretty">{{ t('access.forgotDone') }}</p>
    <template v-else>
      <p class="mt-2 text-muted text-pretty">{{ t('access.forgotText') }}</p>
      <form class="mt-7 space-y-4" @submit.prevent="submit">
        <UFormField :label="t('access.email')"><UInput v-model="email" class="w-full" type="email" required autocomplete="email" /></UFormField>
        <p v-if="error" role="alert" class="text-error font-medium">{{ error }}</p>
        <UButton type="submit" size="lg" block :loading="busy">{{ t('access.forgotAction') }}</UButton>
      </form>
    </template>
    <UButton class="mt-6 -ml-2" variant="ghost" color="neutral" icon="i-lucide-arrow-left" to="/accesso">{{ t('access.backToSignIn') }}</UButton>
  </div>
</template>
