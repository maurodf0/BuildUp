import { Capacitor } from '@capacitor/core'
import { PushNotifications } from '@capacitor/push-notifications'

const CHANNEL = 'coach'
/** Le notifiche aprono solo queste pagine: l'indirizzo che arriva da fuori non si segue alla cieca. */
const PAGES = ['/', '/check', '/tecnica']
let listening = false

/** Avvisi del coach. Senza la configurazione di Firebase nell'app non si registra nulla: il plugin farebbe chiudere l'app. */
export function usePush() {
  const nuxt = useNuxtApp()
  const account = useAccountStore()
  const router = useRouter()
  const possible = computed(() => useRuntimeConfig().public.push === true && Capacitor.isNativePlatform() && account.mode === 'account' && !!account.extras?.pushAvailable)

  async function listen() {
    if (listening) return
    listening = true
    await PushNotifications.createChannel({ id: CHANNEL, name: nuxt.$i18n.t('push.channel'), importance: 4, visibility: 1, vibration: true })
    await PushNotifications.addListener('registration', async ({ value }) => {
      const db = await nuxt.$database()
      if (await db.meta('pushToken') === value) return
      await account.api.call('PUT', '/api/v1/client/device', { token: value, platform: Capacitor.getPlatform() })
      await db.setMeta({ pushToken: value })
    })
    await PushNotifications.addListener('pushNotificationReceived', () => void useSyncStore().run(true))
    await PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      const open = (notification.data as { open?: string } | undefined)?.open ?? '/'
      // Un allenamento in corso non si lascia per un avviso.
      if (PAGES.includes(open) && router.currentRoute.value.path !== '/allenamento') void router.push(open)
      void useSyncStore().run(true)
    })
  }
  /** Registra il telefono se il permesso c'è già. `ask` lo chiede. */
  async function start(ask = false) {
    if (!possible.value) return
    await listen()
    let { receive } = await PushNotifications.checkPermissions()
    if (ask && receive !== 'granted') receive = (await PushNotifications.requestPermissions()).receive
    if (receive === 'granted') await PushNotifications.register()
  }
  /** Prima di uscire: gli avvisi non devono raggiungere un telefono che non è più di questa persona. */
  async function stop() {
    const token = await (await nuxt.$database()).meta('pushToken')
    if (!token) return
    await account.api.call('DELETE', '/api/v1/client/device', { token }).catch(() => undefined)
    if (possible.value) await PushNotifications.unregister().catch(() => undefined)
  }
  return { possible, start, stop }
}
