<script setup lang="ts">
/** Esportazione ed eliminazione: identiche per coach e clienti. */
defineProps<{ deleteText: string }>()
const { t } = useI18n()
const { me } = useMe()
const { message, attempt } = useErrors()
const open = ref(false)
const password = ref('')
const error = ref('')
const busy = ref(false)
const exporting = ref(false)
async function download() {
  exporting.value = true
  await attempt(async () => {
    const blob = await $fetch<Blob>('/api/v1/account/export', { responseType: 'blob' })
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'buildup.json' })
    link.click()
    URL.revokeObjectURL(link.href)
  })
  exporting.value = false
}
async function remove() {
  busy.value = true
  error.value = ''
  try {
    await $fetch('/api/v1/account', { method: 'DELETE', body: { password: password.value } })
    me.value = null
    clearNuxtData()
    open.value = false
    await navigateTo('/accesso')
  }
  catch (e) { error.value = message(e) }
  finally { busy.value = false }
}
</script>

<template>
  <div class="space-y-6">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="max-w-md"><p class="font-medium text-highlighted">{{ t('account.export') }}</p><p class="text-sm text-muted">{{ t('account.exportText') }}</p></div>
      <UButton variant="outline" color="neutral" icon="i-lucide-download" :loading="exporting" @click="download">{{ t('account.exportAction') }}</UButton>
    </div>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div class="max-w-md"><p class="font-medium text-highlighted">{{ t('account.delete') }}</p><p class="text-sm text-muted">{{ deleteText }}</p></div>
      <UButton variant="outline" color="error" @click="open = true">{{ t('account.deleteAction') }}</UButton>
    </div>
    <UModal v-model:open="open" :title="t('account.deleteTitle')" :description="deleteText">
      <template #body>
        <form id="delete-account" @submit.prevent="remove">
          <UFormField :label="t('account.password')" :error="error || undefined"><UInput v-model="password" class="w-full" type="password" autocomplete="current-password" required /></UFormField>
        </form>
      </template>
      <template #footer>
        <UButton variant="ghost" color="neutral" @click="open = false">{{ t('action.cancel') }}</UButton>
        <UButton type="submit" form="delete-account" color="error" :loading="busy">{{ t('account.deleteForever') }}</UButton>
      </template>
    </UModal>
  </div>
</template>
