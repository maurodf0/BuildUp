<script setup lang="ts">
definePageMeta({ layout: 'plain' })
const { t } = useI18n()
const { me, refresh, signOut } = useMe()
const { message } = useErrors()
const name = ref(me.value?.user.name ?? '')
const error = ref('')
const busy = ref(false)
async function submit() {
  busy.value = true
  error.value = ''
  try {
    await $fetch('/api/v1/setup', { method: 'POST', body: { name: name.value, source: savedSource() } })
    await refresh()
    await navigateTo('/')
  }
  catch (e) { error.value = message(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div>
    <h1 class="text-3xl font-bold tracking-tight text-highlighted">{{ t('welcome.title') }}</h1>
    <p class="mt-2 text-muted text-pretty">{{ t('welcome.text') }}</p>
    <form class="mt-7 space-y-4" @submit.prevent="submit">
      <UFormField :label="t('welcome.name')" :help="t('welcome.help')"><UInput v-model="name" class="w-full" required maxlength="80" /></UFormField>
      <p v-if="error" role="alert" class="text-error font-medium">{{ error }}</p>
      <UButton type="submit" size="lg" block :loading="busy">{{ t('welcome.action') }}</UButton>
    </form>
    <UButton class="mt-4 -ml-2" variant="ghost" color="neutral" @click="signOut">{{ t('account.signOut') }}</UButton>
  </div>
</template>
