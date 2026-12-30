import { expect, test } from '@playwright/test'

/** Di simulato c'è solo il ponte verso le notifiche di Android: si guarda cosa gli viene chiesto. */
test('promemoria: si sceglie, si programma per i prossimi giorni e si può togliere', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as any
    w.asked = { scheduled: [], cancelled: 0, native: false }
    const methods: Record<string, (options: any) => Promise<unknown>> = {
      checkPermissions: async () => ({ display: 'granted' }), requestPermissions: async () => ({ display: 'granted' }),
      checkExactNotificationSetting: async () => ({ exact_alarm: 'granted' }), createChannel: async () => undefined, removeDeliveredNotificationsById: async () => undefined,
      cancel: async () => { w.asked.cancelled++; w.asked.scheduled = [] },
      schedule: async ({ notifications }) => { w.asked.scheduled = notifications },
    }
    w.Capacitor = { PluginHeaders: [{ name: 'LocalNotifications', methods: Object.keys(methods).map(name => ({ name, rtype: 'promise' })) }], nativePromise: (_: string, method: string, options: unknown) => methods[method]!(options) }
    // Il database resta quello del browser: "nativo" si accende solo dopo l'apertura.
    Object.defineProperty(w.Capacitor, 'isNativePlatform', { get: () => () => w.asked.native, set: () => undefined })
  })
  await page.goto('/')
  await page.getByRole('button', { name: 'Prova con dati di esempio' }).click()
  await expect(page.getByRole('button', { name: 'Inizia allenamento' })).toBeVisible()
  await page.evaluate(() => { (window as any).asked.native = true })
  await page.locator('nav').getByRole('link', { name: 'Profilo' }).click()
  await page.getByRole('button', { name: /Promemoria allenamento/ }).click()
  const sheet = page.getByRole('dialog')
  await sheet.getByLabel('A che ora').fill('07:05')
  await sheet.getByRole('button', { name: 'S', exact: true }).click()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/f-promemoria.png` })
  await sheet.getByRole('button', { name: 'Attiva il promemoria' }).click()
  await expect(page.getByText(/alle 7:05/)).toBeVisible()
  const scheduled = await page.evaluate(() => (window as any).asked.scheduled.map((n: any) => ({ id: n.id, at: new Date(n.schedule.at).toString(), title: n.title })))
  expect(scheduled.length).toBeGreaterThanOrEqual(15)
  expect(new Set(scheduled.map((n: any) => new Date(n.at).getDay()))).toEqual(new Set([1, 3, 5, 6]))
  expect(scheduled.every((n: any) => n.id >= 100 && new Date(n.at).getHours() === 7 && new Date(n.at).getMinutes() === 5 && n.title === 'Oggi ti alleni')).toBe(true)
  await page.getByRole('button', { name: /Promemoria allenamento/ }).click()
  await sheet.getByRole('button', { name: 'Disattiva' }).click()
  await expect(page.getByRole('button', { name: /Promemoria allenamento Non attivo/ })).toBeVisible()
  expect(await page.evaluate(() => (window as any).asked.scheduled)).toEqual([])
})
