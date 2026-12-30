import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { reminderSchema, reminderTimes } from '@buildup/shared'
import type { Reminder } from '@buildup/shared'

/** Un numero per ogni avviso programmato: 28 bastano per quattro settimane. */
const FIRST = 100
const COUNT = 28
const CHANNEL = 'reminder'
const reminder = shallowRef<Reminder | null>(null)

/** Promemoria deciso da chi si allena. Lo tiene il telefono: funziona anche senza rete e non passa dal server. */
export function useReminder() {
  const { $database, $i18n } = useNuxtApp()
  const available = Capacitor.isNativePlatform()

  async function load() {
    const saved = reminderSchema.safeParse(JSON.parse(await (await $database()).meta('reminder') || 'null'))
    reminder.value = saved.success ? saved.data : null
  }
  /** Si riprogramma a ogni apertura e a fine allenamento, così un giorno già fatto non disturba. */
  async function schedule() {
    if (!available) return
    await LocalNotifications.cancel({ notifications: Array.from({ length: COUNT }, (_, i) => ({ id: FIRST + i })) })
    if (!reminder.value || (await LocalNotifications.checkPermissions()).display !== 'granted') return
    const now = Date.now()
    const done = await (await $database()).completedAt(new Date(now).setHours(0, 0, 0, 0))
    if (Capacitor.getPlatform() === 'android') await LocalNotifications.createChannel({ id: CHANNEL, name: $i18n.t('reminder.channel'), importance: 3, visibility: 1 })
    await LocalNotifications.schedule({
      notifications: reminderTimes(reminder.value, now, done.length > 0).slice(0, COUNT).map((at, i) => ({
        id: FIRST + i, channelId: CHANNEL, title: $i18n.t('reminder.notice'), body: $i18n.t('reminder.body'), schedule: { at: new Date(at), allowWhileIdle: true },
      })),
    })
  }
  async function refresh() {
    await load()
    await schedule()
  }
  /** Falso se il telefono blocca le notifiche: la scelta resta salvata, ma va detto. */
  async function set(value: Reminder | null): Promise<boolean> {
    await (await $database()).setMeta({ reminder: value ? JSON.stringify(value) : '' })
    reminder.value = value
    if (available && value) await LocalNotifications.requestPermissions()
    const allowed = !available || !value || (await LocalNotifications.checkPermissions()).display === 'granted'
    await schedule()
    return allowed
  }
  return { available, reminder, refresh, set }
}
