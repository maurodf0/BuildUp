<script setup lang="ts">
definePageMeta({ layout: 'plain' })
const { t } = useI18n()
const route = useRoute()
const { refresh } = useMe()
const { message } = useErrors()
const signUp = ref(route.query.nuovo !== undefined)
const form = reactive({ name: '', email: savedHandoff()?.email ?? '', password: '' })
const brought = savedHandoff()?.draft
const error = ref('')
const busy = ref(false)

async function submit() {
  error.value = ''
  busy.value = true
  try {
    await $fetch(`/api/auth/${signUp.value ? 'sign-up' : 'sign-in'}/email`, { method: 'POST', body: signUp.value ? form : { email: form.email, password: form.password } })
    await refresh()
    // Si torna solo a una pagina interna: un indirizzo esterno nel link non viene seguito.
    const next = String(route.query.poi ?? '/')
    await navigateTo(/^\/(?!\/)/.test(next) ? next : '/')
  }
  catch (e) { error.value = message(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div>
    <h1 class="text-3xl font-bold tracking-tight text-highlighted">{{ t(signUp ? 'access.signUpTitle' : 'access.signInTitle') }}</h1>
    <p v-if="signUp" class="mt-2 text-muted">{{ t(brought ? 'access.trialWithPlan' : 'access.trial') }}</p>
    <form class="mt-7 space-y-4" @submit.prevent="submit">
      <UFormField v-if="signUp" :label="t('access.name')"><UInput v-model="form.name" class="w-full" required autocomplete="name" maxlength="80" /></UFormField>
      <UFormField :label="t('access.email')"><UInput v-model="form.email" class="w-full" type="email" required autocomplete="email" /></UFormField>
      <UFormField :label="t('access.password')" :help="signUp ? t('access.passwordHelp') : undefined">
        <UInput v-model="form.password" class="w-full" type="password" required :minlength="signUp ? 10 : undefined" maxlength="128" :autocomplete="signUp ? 'new-password' : 'current-password'" />
      </UFormField>
      <NuxtLink v-if="!signUp" to="/password-dimenticata" class="inline-block font-medium text-(--selected-text) underline underline-offset-4">{{ t('access.forgot') }}</NuxtLink>
      <p v-if="error" role="alert" class="text-error font-medium">{{ error }}</p>
      <UButton type="submit" size="lg" block :loading="busy">{{ t(signUp ? 'access.signUp' : 'access.signIn') }}</UButton>
    </form>
    <p class="mt-6 text-muted">
      {{ t(signUp ? 'access.haveAccount' : 'access.noAccount') }}
      <button type="button" class="font-semibold text-(--selected-text) underline underline-offset-4" @click="signUp = !signUp; error = ''">{{ t(signUp ? 'access.signIn' : 'access.signUp') }}</button>
    </p>
  </div>
</template>
