<script setup lang="ts">
import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'

const { t } = useI18n()
const account = useAccountStore()
const sync = useSyncStore()
const store = useWorkoutStore()
const alert = useRestAlert()
const problem = useProblem()
const format = useFormat()
const saveState = useSaveState()
const colorMode = useColorMode()
const health = useConsent('health')
const photos = useConsent('photos')
const imports = useConsent('import')
const videos = useConsent('videos')
const push = usePush()
const pack = computed(() => {
  const p = account.extras?.pack
  if (!p) return
  const left = p.sessions === null ? '' : t('pack.left', { n: Math.max(0, p.sessions - p.uses.length), of: p.sessions }, Math.max(0, p.sessions - p.uses.length))
  const until = p.endsOn ? t('pack.until', { date: format.shortDay(new Date(`${p.endsOn}T12:00`).getTime()) }) : ''
  return { title: p.title, text: [left, until].filter(Boolean).join(', ') }
})
const setNotices = (value: boolean) => act('notices', async () => {
  await account.api.call('PATCH', '/api/v1/client/settings', { notify: value })
  await sync.run(true)
  if (value) await push.start(true)
})
const consents = computed(() => [{ kind: 'health' as const, ...health }, { kind: 'photos' as const, ...photos }, ...account.extras?.photosAvailable && !account.solo ? [{ kind: 'videos' as const, ...videos }] : [], ...hasHealth() ? [{ kind: 'import' as const, ...imports }] : []])
const error = ref('')
const busy = ref('')
const leaving = ref(false)
const deleting = ref(false)
const password = ref('')
const { brand } = useBrand()
useTone(() => undefined)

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
async function gone() {
  leaving.value = deleting.value = false
  store.today = null
  store.session = null
  await sync.load()
  await useReminder().refresh().catch(() => undefined)
  await navigateTo('/accesso', { replace: true })
}
const leave = () => act('leave', async () => { await account.signOut(); await gone() })
const remove = () => act('delete', async () => { await account.deleteAccount(password.value); await gone() })
const unsent = computed(() => sync.counts.pending + sync.counts.conflicts + sync.counts.rejected)
const row = 'flex items-center justify-between gap-4 min-h-16 py-2 border-t border-default first:border-0'
</script>

<template>
  <div class="flex-1 flex flex-col">
    <PageField :title="account.user?.name ?? t('profile.demoTitle')" :done="{}" :brand="brand"><p v-if="account.mode === 'account'">{{ account.solo ? t('solo.profile') : t('profile.coach', { coach: account.extras?.coach ?? '' }) }}</p><p v-else class="text-pretty">{{ t('profile.demoText') }}</p></PageField>
    <main class="flex-1 w-full mx-auto max-w-xl px-5 pb-10 -mt-6 space-y-9">
      <p v-if="error" role="alert" class="text-error">{{ error }}</p>

      <section v-if="account.mode === 'account'" aria-labelledby="sync">
        <h2 id="sync" class="text-xl font-semibold text-highlighted">{{ t('sync.title') }}</h2>
        <SaveStatus class="mt-2 text-base" :state="saveState.state" :label="saveState.label" />
        <p class="num mt-1 text-muted">{{ sync.counts.pending ? t('sync.pending', { n: sync.counts.pending }, sync.counts.pending) : sync.syncedAt ? t('sync.last', { when: format.moment(sync.syncedAt) }) : '' }}</p>
        <SyncIssues class="mt-4" />
        <UButton v-if="account.expired" class="mt-4" size="xl" block to="/accesso" :label="t('sync.signIn')" />
        <UButton v-else class="mt-4" size="xl" block variant="soft" icon="i-lucide-refresh-cw" :loading="sync.running" :label="t('sync.now')" @click="sync.run(true)" />
      </section>

      <section v-if="pack" aria-labelledby="pack"><h2 id="pack" class="text-xl font-semibold text-highlighted">{{ pack.title }}</h2><p class="num mt-1 text-lg text-toned">{{ pack.text }}</p></section>

      <NuxtLink v-if="account.mode === 'account' && !account.solo" to="/partenza" class="flex items-center gap-4 min-h-18 px-4 py-2 rounded-3xl bg-muted active:brightness-95"><UIcon name="i-lucide-clipboard-list" class="size-6 shrink-0 text-(--selected-text)" /><span class="flex-1"><span class="block text-lg font-semibold text-highlighted">{{ t('person.link') }}</span><span class="block text-sm text-toned">{{ t('person.linkText') }}</span></span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" /></NuxtLink>

      <NuxtLink v-if="account.extras?.review" to="/recensione" class="flex items-center gap-4 min-h-18 px-4 py-2 rounded-3xl bg-muted active:brightness-95"><UIcon name="i-lucide-quote" class="size-6 shrink-0 text-(--selected-text)" /><span class="flex-1 text-lg font-semibold text-highlighted">{{ t('review.title') }}</span><UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-muted" /></NuxtLink>

      <CoachContacts />

      <section aria-labelledby="look">
        <h2 id="look" class="mb-3 text-xl font-semibold text-highlighted">{{ t('profile.look') }}</h2>
        <div role="group" aria-labelledby="look" class="flex p-1 rounded-full bg-muted">
          <button v-for="mode in ['system', 'light', 'dark'] as const" :key="mode" type="button" :aria-pressed="colorMode.preference === mode" class="flex-1 h-12 rounded-full font-semibold" :class="colorMode.preference === mode ? 'tone-button text-white' : 'text-toned'" @click="colorMode.preference = mode">{{ t(`profile.${mode}`) }}</button>
        </div>
        <div v-if="alert.permission.value !== 'unsupported'" class="mt-3" :class="row">
          <span><span class="block text-lg font-medium text-highlighted">{{ t('alert.askTitle') }}</span><span class="block text-sm text-muted">{{ t(`profile.alert.${alert.permission.value}`) }}</span></span>
          <UButton v-if="alert.permission.value === 'unknown' || alert.permission.value === 'inexact'" variant="soft" :label="t('profile.enable')" @click="alert.request()" />
        </div>
        <div v-if="account.mode === 'account' && !account.solo && account.extras?.noticesAvailable" class="mt-3" :class="row">
          <span class="flex-1"><span class="block text-lg font-medium text-highlighted">{{ t('push.title') }}</span><span class="block text-sm text-muted text-pretty">{{ t(push.possible.value ? 'push.text' : 'push.mail') }}</span></span>
          <USwitch size="xl" :model-value="account.extras.notify" :disabled="busy === 'notices'" :aria-label="t('push.title')" class="p-3 -mr-3" @update:model-value="setNotices" />
        </div>
        <ReminderRow />
      </section>

      <template v-if="account.mode === 'account'">
        <section aria-labelledby="privacy">
          <h2 id="privacy" class="mb-1 text-xl font-semibold text-highlighted">{{ t('profile.privacy') }}</h2>
          <div v-for="c in consents" :key="c.kind" :class="row">
            <span class="flex-1"><span class="block text-lg font-medium text-highlighted">{{ t(`consent.${c.kind}.short`) }}</span><span class="block text-sm text-muted">{{ c.error.value || t(c.granted.value ? 'consent.on' : 'consent.off') }}</span></span>
            <USwitch size="xl" :model-value="c.granted.value" :disabled="c.busy.value" :aria-label="t(`consent.${c.kind}.short`)" class="p-3 -mr-3" @update:model-value="c.kind === 'import' && !$event ? navigateTo('/progressi?sezione=attivita&scollega=1') : c.set($event)" />
          </div>
          <button type="button" class="w-full text-left" :class="row" :disabled="!!busy" @click="exportData"><span><span class="block text-lg font-medium text-highlighted">{{ t('profile.export') }}</span><span class="block text-sm text-muted">{{ t('profile.exportText') }}</span></span><UIcon :name="busy === 'export' ? 'i-lucide-loader-circle' : 'i-lucide-download'" class="size-5 text-muted" :class="{ 'animate-spin': busy === 'export' }" /></button>
          <button type="button" class="w-full text-left" :class="row" @click="deleting = true"><span class="text-lg font-medium text-error">{{ t('profile.delete') }}</span><UIcon name="i-lucide-chevron-right" class="size-5 text-muted" /></button>
        </section>
        <UButton size="xl" block variant="outline" color="neutral" :label="t('profile.leave')" @click="leaving = true" />
      </template>
      <UButton v-else size="xl" block :label="t('profile.leaveDemo')" @click="leaving = true" />
    </main>

    <USlideover v-model:open="leaving" side="bottom" :title="t(account.mode === 'demo' ? 'profile.leaveDemo' : 'profile.leave')" :description="account.mode === 'demo' ? t('profile.leaveDemoText') : unsent ? t('profile.leaveUnsent', { n: unsent }, unsent) : t('profile.leaveText')">
      <template #footer>
        <div class="w-full space-y-2">
          <UButton v-if="unsent && account.mode === 'account'" size="xl" block :loading="sync.running" :label="t('sync.now')" @click="sync.run(true)" />
          <UButton size="xl" block :color="unsent && account.mode === 'account' ? 'error' : 'primary'" :variant="unsent && account.mode === 'account' ? 'outline' : 'solid'" :loading="busy === 'leave'" :label="t(account.mode === 'demo' ? 'profile.leaveDemoAction' : unsent ? 'profile.leaveAnyway' : 'profile.leave')" @click="leave" />
          <UButton size="xl" block variant="ghost" color="neutral" :label="t('edit.cancel')" @click="leaving = false" />
        </div>
      </template>
    </USlideover>
    <USlideover v-model:open="deleting" side="bottom" :title="t('profile.deleteTitle')" :description="t('profile.deleteText')">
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
