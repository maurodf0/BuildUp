<script setup lang="ts">
import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'

const store = useWorkoutStore()
const alert = useRestAlert()
const router = useRouter()
const route = useRoute()
const state = ref<'opening' | 'ready' | 'failed'>('opening')

async function open() {
  state.value = 'opening'
  try {
    await store.loadToday()
    // Un allenamento aperto si riprende da dove era, senza passaggi intermedi.
    if (store.today!.active) {
      await store.resume(store.today!.active.id)
      await router.replace('/allenamento')
    }
    state.value = 'ready'
  }
  catch {
    state.value = 'failed'
  }
}

onMounted(async () => {
  void open()
  void alert.refresh().catch(() => undefined)
  if (!Capacitor.isNativePlatform()) return
  await App.addListener('resume', () => void alert.refresh().catch(() => undefined))
  await App.addListener('backButton', () => {
    // Il tasto Indietro chiude prima il pannello aperto, poi la schermata, infine l'app.
    const dialog = document.querySelector('[role="dialog"][data-state="open"]')
    if (dialog) dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    else if (route.path !== '/') void router.push('/')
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
    <NuxtPage v-else-if="state === 'ready'" />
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
