<script setup lang="ts">
import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

/** Esportare ed eliminare l'account: uguali per chi allena e per chi si allena. */
/** `gone` è una funzione e non un evento: eliminato l'account questo componente sparisce, e un evento andrebbe perso. */
const props = defineProps<{ exportText: string, deleteText: string, gone: () => unknown }>()
const { t } = useI18n()
const account = useAccountStore()
const problem = useProblem()
const busy = ref('')
const error = ref('')
const deleting = ref(false)
const password = ref('')
async function act(name: string, job: () => Promise<unknown>) {
  busy.value = name
  error.value = ''
  try { await job() }
  catch (e) { error.value = problem(e) }
  finally { busy.value = '' }
}
const exportData = () => act('export', async () => {
  const data = JSON.stringify(await account.api.call('GET', '/api/v1/account/export'), null, 2)
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({ path: 'buildup.json', data, directory: Directory.Cache, encoding: Encoding.UTF8 })
    // Annullare la condivisione non è un errore. La copia temporanea non deve restare.
    await Share.share({ files: [uri] }).catch(() => undefined)
    await Filesystem.deleteFile({ path: 'buildup.json', directory: Directory.Cache }).catch(() => undefined)
    return
  }
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([data], { type: 'application/json' })), download: 'buildup.json' })
  link.click()
  URL.revokeObjectURL(link.href)
})
const remove = () => act('delete', async () => {
  const { gone } = props
  await account.deleteAccount(password.value)
  deleting.value = false
  await gone()
})
const row = 'w-full text-left flex items-center justify-between gap-4 min-h-16 py-2 border-t border-default first:border-0'
</script>

<template>
  <div>
    <p v-if="error && !deleting" role="alert" class="text-error">{{ error }}</p>
    <button type="button" :class="row" :disabled="!!busy" @click="exportData"><span><span class="block text-lg font-medium text-highlighted">{{ t('profile.export') }}</span><span class="block text-sm text-muted">{{ exportText }}</span></span><UIcon :name="busy === 'export' ? 'i-lucide-loader-circle' : 'i-lucide-download'" class="size-5 shrink-0 text-muted" :class="{ 'animate-spin': busy === 'export' }" /></button>
    <button type="button" :class="row" @click="deleting = true"><span class="text-lg font-medium text-error">{{ t('profile.delete') }}</span><UIcon name="i-lucide-chevron-right" class="size-5 text-muted" /></button>
    <USlideover v-model:open="deleting" side="bottom" :title="t('profile.deleteTitle')" :description="deleteText">
      <template #body>
        <form id="delete" @submit.prevent="remove"><label><span class="block mb-1 text-sm text-muted">{{ t('profile.password') }}</span><input v-model="password" type="password" required autocomplete="current-password" class="w-full h-14 rounded-2xl bg-muted px-4 text-lg text-highlighted focus:outline-2 outline-primary"></label></form>
        <p v-if="error" role="alert" class="mt-3 text-error">{{ error }}</p>
      </template>
      <template #footer>
        <div class="w-full space-y-2"><UButton size="xl" block color="error" type="submit" form="delete" :loading="busy === 'delete'" :label="t('profile.deleteAction')" /><UButton size="xl" block variant="ghost" color="neutral" :label="t('edit.cancel')" @click="deleting = false" /></div>
      </template>
    </USlideover>
  </div>
</template>
