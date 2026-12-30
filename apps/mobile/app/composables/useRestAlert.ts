import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'

const ID = 1
const PHASES = Array.from({ length: 40 }, (_, i) => 100 + i)
const CHANNEL = 'rest'
export type AlertPermission = 'unsupported' | 'unknown' | 'granted' | 'inexact' | 'denied'

/** Avviso di fine recupero, affidato al sistema: arriva anche a schermo spento o app chiusa. */
export function useRestAlert() {
  const { $i18n } = useNuxtApp()
  const permission = useState<AlertPermission>('rest-alert', () => 'unknown')
  const native = Capacitor.isNativePlatform()

  async function refresh() {
    if (!native) return permission.value = 'unsupported'
    const { display } = await LocalNotifications.checkPermissions()
    if (display === 'denied') return permission.value = 'denied'
    if (display !== 'granted') return permission.value = 'unknown'
    if (Capacitor.getPlatform() !== 'android') return permission.value = 'granted'
    const { exact_alarm } = await LocalNotifications.checkExactNotificationSetting()
    return permission.value = exact_alarm === 'granted' ? 'granted' : 'inexact'
  }

  async function request() {
    if (!native) return
    await LocalNotifications.requestPermissions()
    // Android 14 e successivi: gli allarmi precisi si concedono da una schermata di sistema.
    if (await refresh() === 'inexact') await LocalNotifications.changeExactNotificationSetting()
    await refresh()
  }

  async function cancel() {
    if (!native) return
    await LocalNotifications.cancel({ notifications: [{ id: ID }] })
    await LocalNotifications.removeDeliveredNotificationsById({ ids: [ID] })
  }

  /** Stesso id: riprogrammare sostituisce, non duplica. */
  async function schedule(endsAt: number) {
    if (!native) return
    await cancel()
    if (endsAt <= Date.now()) return
    const state = await refresh()
    if (state !== 'granted' && state !== 'inexact') return
    if (Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({ id: CHANNEL, name: $i18n.t('alert.channel'), importance: 4, visibility: 1, vibration: true })
    }
    await LocalNotifications.schedule({
      notifications: [{
        id: ID,
        channelId: CHANNEL,
        title: $i18n.t('alert.title'),
        body: $i18n.t('alert.body'),
        isExactNotification: state === 'granted',
        schedule: { at: new Date(endsAt), allowWhileIdle: true },
      }],
    })
  }

  /** Cambi di un blocco a tempo. Il sistema accetta poche decine di avvisi alla volta: i successivi si aggiungono strada facendo. */
  async function schedulePhases(list: { at: number, title: string }[]) {
    if (!native) return
    await cancelPhases()
    const state = await refresh()
    const next = list.filter(x => x.at > Date.now()).slice(0, PHASES.length)
    if ((state !== 'granted' && state !== 'inexact') || !next.length) return
    if (Capacitor.getPlatform() === 'android') await LocalNotifications.createChannel({ id: CHANNEL, name: $i18n.t('alert.channel'), importance: 4, visibility: 1, vibration: true })
    await LocalNotifications.schedule({
      notifications: next.map((x, i) => ({ id: PHASES[i]!, channelId: CHANNEL, title: x.title, body: $i18n.t('circuit.alert'), isExactNotification: state === 'granted', schedule: { at: new Date(x.at), allowWhileIdle: true } })),
    })
  }
  async function cancelPhases() {
    if (!native) return
    await LocalNotifications.cancel({ notifications: PHASES.map(id => ({ id })) })
    await LocalNotifications.removeDeliveredNotificationsById({ ids: PHASES })
  }

  return { schedulePhases, cancelPhases, permission, refresh, request, schedule, cancel }
}
