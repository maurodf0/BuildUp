<script setup lang="ts">
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'

const store = useWorkoutStore()
const account = useAccountStore()
const sync = useSyncStore()
const alert = useRestAlert()
const router = useRouter()
const route = useRoute()
applyBrand()
const state = ref<'opening' | 'ready' | 'failed'>('opening')

async function open() {
  state.value = 'opening'
  try {
    await account.boot()
    await store.loadToday()
    await sync.load()
    await useHabitsStore().load()
    if (account.mode === 'none' && route.path !== '/accesso') await router.replace('/accesso')
    if (account.mode === 'coach') await router.replace(account.expired ? '/accesso' : route.path.startsWith('/coach') ? route.fullPath : '/coach')
    // Un allenamento aperto si riprende da dove era, senza passaggi intermedi.
    if (store.today?.active) {
      await store.resume(store.today.active.id)
      await router.replace('/allenamento')
    }
    state.value = 'ready'
    void sync.run(true)
    void useReminder().refresh().catch(() => undefined)
  }
  catch {
    state.value = 'failed'
  }
}

onMounted(async () => {
  void open()
  void alert.refresh().catch(() => undefined)
  window.addEventListener('online', () => void sync.run(true))
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void sync.run(true))
  if (!Capacitor.isNativePlatform()) return
  // Link d'invito: buildup://invito/CODICE
  const follow = (url?: string) => {
    const code = url && /^buildup:\/\/invito\/([A-Za-z0-9-]{10,12})$/.exec(url)?.[1]
    if (code && account.mode !== 'account' && account.mode !== 'coach') void router.push({ path: '/accesso', query: { codice: code } })
  }
  await App.addListener('appUrlOpen', ({ url }) => follow(url))
  void App.getLaunchUrl().then(launch => follow(launch?.url))
  await App.addListener('resume', () => void alert.refresh().catch(() => undefined))
  await App.addListener('backButton', () => {
    // Il tasto Indietro chiude prima il pannello aperto, poi la schermata, infine l'app.
    const dialog = document.querySelector('[role="dialog"][data-state="open"]')
    if (dialog) dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    else if (route.path !== (account.mode === 'coach' ? '/coach' : '/')) void router.push(account.mode === 'coach' ? '/coach' : '/')
    else void App.minimizeApp()
  })
})
</script>

<template>
  <UApp :toaster="null">
    <main v-if="state === 'failed'" class="min-h-dvh mx-auto max-w-xl px-5 flex flex-col justify-center gap-4">
      <h1 class="text-2xl font-semibold text-highlighted">{{ $t('boot.failedTitle') }}</h1>
      <p class="text-toned">{{ $t('boot.failedBody') }}</p>
      <UButton size="xl" block :label="$t('boot.retry')" @click="open" />
    </main>
    <NuxtLayout v-else-if="state === 'ready'"><NuxtPage /></NuxtLayout>
    <main v-else class="min-h-dvh mx-auto max-w-xl px-5 pt-[calc(var(--inset-top)+1.5rem)]" aria-busy="true">
      <p class="sr-only">{{ $t('boot.opening') }}</p>
      <div class="h-9 w-40 rounded bg-muted" />
      <div class="mt-3 h-5 w-64 rounded bg-muted" />
      <div class="mt-10 space-y-6">
        <div v-for="i in 6" :key="i" class="h-5 rounded bg-muted" />
      </div>
    </main>
  </UApp>
</template>
