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
    const draft = savedHandoff()?.draft
    clearHandoff()
    // La scheda scritta sul sito diventa un modello. Se non riesce, l'account c'è comunque.
    const id = draft && await $fetch<{ id: string }>('/api/v1/programs', { method: 'POST', body: { name: draft.name, clientId: null } })
      .then(({ id }) => $fetch(`/api/v1/programs/${id}/draft` as string, { method: 'PUT', body: { baseRev: 1, draft, endsOn: null } }).then(() => id)).catch(() => undefined)
    await navigateTo(id ? `/schede/${id}` : '/')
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
