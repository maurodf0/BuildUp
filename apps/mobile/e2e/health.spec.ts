import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'

/** Server vero. Di simulato c'è solo Health Connect, che esiste soltanto su un telefono Android. */
const API = 'http://localhost:3197'
const PASSWORD = 'una-password-lunga'
const DAY = 86_400_000

async function fakeHealth(page: Page, status: Record<string, unknown>) {
  await page.addInitScript(({ status, DAY }) => {
    const now = Date.now()
    const w = window as any
    w.health = { status, reads: [] as number[], asked: 0 }
    // Lo stesso canale con cui Android espone un ponte nativo alla pagina.
    const methods: Record<string, (options: any) => Promise<unknown>> = {
      status: async () => {
        w.health.asked++
        if (w.health.broken) throw new Error('health_connect')
        return w.health.status
      },
      connect: async () => (w.health.status = { ...w.health.status, weight: true, sessions: true, steps: true, sleep: true, burned: true, eaten: true, heart: true }),
      during: async (window: any) => {
        w.health.during = window
        return w.health.none ? { sources: [] } : { burned: 312.4, steps: 1840, ...window.heart ? { heartAvg: 118, heartMax: 154 } : {}, sources: ['com.sec.android.app.shealth'] }
      },
      openSettings: async () => undefined,
      read: async ({ from }: { from: number }) => {
        w.health.reads.push(from)
        const d = new Date()
        const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        const woke = new Date().setHours(0, 30, 0, 0)
        return {
          weights: [{ at: now - 900 * DAY, kg: 82.349999 }, { at: now - 2 * DAY, kg: 78.1 }],
          sessions: [
            { id: 'a', kind: 'running', start: now - 800 * DAY, end: now - 800 * DAY + 1_860_000, source: 'com.google.android.apps.fitness' },
            { id: 'b', kind: 'strength', start: now - DAY, end: now - DAY + 3_600_000, source: 'com.strava' },
          ],
          daily: [{ day, steps: 8123 }, { day, burned: 2310.6 }, { day, eaten: 1890 }],
          sleeps: [{ start: woke - 8 * 3_600_000, end: woke, awake: 1_800_000, source: 'com.fitbit' }],
        }
      },
    }
    w.Capacitor = {
      PluginHeaders: [{ name: 'HealthHistory', methods: Object.keys(methods).map(name => ({ name, rtype: 'promise' })) }],
      nativePromise: (_: string, method: string, options: unknown) => methods[method]!(options),
    }
  }, { status, DAY })
}
const ready = { available: 'yes', weight: false, sessions: false, history: false, historySupported: true }

test('Health Connect: consenso, storico, niente doppioni, il coach lo vede, si elimina tutto', async ({ page, playwright }) => {
  const ip = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`
  const api = await playwright.request.newContext({ baseURL: API, extraHTTPHeaders: { 'x-forwarded-for': ip(), 'origin': API } })
  const post = async (path: string, data: unknown = {}) => (await api.post(path, { data })).json()
  await post('/api/auth/sign-up/email', { name: 'Marta', email: `${randomUUID()}@example.test`, password: PASSWORD })
  await post('/api/v1/setup', { name: 'Marta Conti' })
  const { id } = await post('/api/v1/clients', { name: 'Giulia' })
  const { code } = await post(`/api/v1/clients/${id}/invite`)
  const seen = async () => (await api.get(`/api/v1/clients/${id}`)).json()

  const address = ip()
  await page.route(`${API}/**`, route => route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': address } }))
  await fakeHealth(page, ready)
  await page.goto('/')
  await page.getByRole('button', { name: 'Ho un codice' }).click()
  await page.getByLabel('Indirizzo del server').fill(API)
  await page.getByLabel('Codice d\'invito').fill(code)
  await page.getByRole('button', { name: 'Continua' }).click()
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crea account' }).click()
  await page.getByRole('link', { name: 'Progressi' }).click()
  await page.getByRole('button', { name: 'Attività', exact: true }).click()

  // Prima del consenso non si legge nulla dal telefono.
  await expect(page.getByRole('button', { name: 'Collega Health Connect' })).toHaveCount(0)
  expect(await page.evaluate(() => (window as any).health.reads)).toEqual([])
  // Se Health Connect non risponde si dice, e si può riprovare.
  await page.evaluate(() => { (window as any).health.broken = true })
  await page.getByRole('button', { name: 'Acconsento' }).click()
  await expect(page.getByRole('alert')).toHaveText('Health Connect non risponde. Riprova tra poco.')
  // Il pannello e la sincronizzazione appena conclusa chiedono entrambi: se la seconda riuscisse, l'errore sparirebbe da solo.
  await expect.poll(() => page.evaluate(() => (window as any).health.asked)).toBeGreaterThanOrEqual(2)
  await expect(page.getByRole('button', { name: 'Riprova' })).toBeVisible()
  await page.evaluate(() => { (window as any).health.broken = false })
  await page.getByRole('button', { name: 'Riprova' }).click()
  await page.getByRole('button', { name: 'Collega Health Connect' }).click()
  await expect(page.getByText('Corsa')).toBeVisible()
  await expect(page.getByText('Google Fit', { exact: true })).toBeVisible()
  await expect(page.getByText('31 min')).toBeVisible()
  await expect(page.getByText('solo gli ultimi 30 giorni')).toBeVisible()
  const first = await seen()
  expect(first.activities.map((a: any) => a.kind)).toEqual(['strength', 'running'])
  expect(first.measurements.map((m: any) => Number(m.value)).sort()).toEqual([78.1, 82.35])

  expect(first.daily.map((d: any) => `${d.kind} ${d.value}`).sort()).toEqual(['burned 2311', 'eaten 1890', 'sleep 450', 'steps 8123'])

  // Con il permesso sullo storico si rilegge da capo, e nulla si duplica.
  await page.evaluate(() => { (window as any).health.status.history = true })
  await page.getByRole('button', { name: 'Aggiorna' }).click()
  await expect(page.getByText('solo gli ultimi 30 giorni')).toBeHidden()
  await expect.poll(() => page.evaluate(() => (window as any).health.reads.at(-1))).toBe(0)
  await expect.poll(async () => (await seen()).activities.length).toBe(2)
  if (process.env.SHOTS) {
    for (const scheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme: scheme })
      await page.screenshot({ path: `${process.env.SHOTS}/attivita-${scheme}.png` })
    }
  }

  // Dal profilo: consenso ritirato e dati eliminati insieme.
  await page.getByRole('link', { name: 'Profilo' }).click()
  await page.getByRole('switch', { name: 'Dati da altre app' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Scollega ed elimina' }).click()
  await expect(page.getByRole('button', { name: 'Acconsento' })).toBeVisible()
  expect(await seen()).toMatchObject({ activities: [], measurements: [], daily: [] })
  await api.dispose()
})

test('riepilogo di fine allenamento: chili spostati e dati salute, il battito resta sul telefono', async ({ page, playwright }) => {
  const ip = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`
  const api = await playwright.request.newContext({ baseURL: API, extraHTTPHeaders: { 'x-forwarded-for': ip(), 'origin': API } })
  const post = async (path: string, data: unknown = {}) => (await api.post(path, { data })).json()
  await post('/api/auth/sign-up/email', { name: 'Marta', email: `${randomUUID()}@example.test`, password: PASSWORD })
  await post('/api/v1/setup', { name: 'Marta Conti' })
  const { id } = await post('/api/v1/clients', { name: 'Giulia' })
  const template = (await (await api.get('/api/v1/programs')).json()).find((p: any) => p.name.startsWith('Tre'))
  const program = await post('/api/v1/programs', { name: 'Forza', clientId: id, copyOf: template.id })
  await post(`/api/v1/programs/${program.id}/publish`)
  const { code } = await post(`/api/v1/clients/${id}/invite`)
  const address = ip()
  const sent: string[] = []
  await page.route(`${API}/**`, (route) => {
    sent.push(route.request().postData() ?? '')
    return route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': address } })
  })
  await fakeHealth(page, ready)
  await page.goto('/')
  await page.getByRole('button', { name: 'Ho un codice' }).click()
  await page.getByLabel('Indirizzo del server').fill(API)
  await page.getByLabel('Codice d\'invito').fill(code)
  await page.getByRole('button', { name: 'Continua' }).click()
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crea account' }).click()

  await page.getByRole('button', { name: 'Inizia allenamento' }).click()
  const set = async (kg: string, reps: string) => {
    await page.getByLabel('Peso in kg').fill(kg)
    await page.getByLabel('Ripetizioni', { exact: true }).fill(reps)
    await page.getByTestId('register').click()
  }
  await set('62,5', '8')
  await expect(page.getByText('62,5')).not.toHaveCount(0)
  await page.getByRole('button', { name: /apri l'elenco/ }).click()
  await page.getByRole('button', { name: 'Concludi allenamento' }).click()
  await page.getByRole('button', { name: 'Concludi allenamento' }).last().click()

  await expect(page.getByRole('heading', { name: 'Allenamento completato' })).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: 'Salvato e sincronizzato' })).toBeVisible()
  await expect(page.getByText('500 kg').first()).toBeVisible()
  await expect(page.getByText('1 di 6')).toBeVisible()
  // Non collegato: si propone, senza dati inventati.
  await page.getByRole('link', { name: /Aggiungi calorie e battito/ }).click()
  await page.getByRole('button', { name: 'Acconsento' }).click()
  await page.getByRole('button', { name: 'Collega Health Connect' }).click()
  await expect(page.getByText('Corsa')).toBeVisible()
  await page.goBack()
  const from = page.getByRole('region', { name: 'Dati salute' })
  await expect(from.getByText('312 kcal')).toBeVisible()
  await expect(from.getByText('118 bpm')).toBeVisible()
  await expect(from.getByText('154 bpm')).toBeVisible()
  await expect(from.getByText('Il battito resta su questo telefono.')).toBeVisible()
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/f-fine.png`, fullPage: true })
  const window = await page.evaluate(() => (globalThis as any).health.during)
  expect(window.to - window.from).toBe(60_000)
  expect(sent.join('')).not.toMatch(/heart|bpm|:(118|154)[,}]/)
  await page.setViewportSize({ width: 320, height: 700 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/f-fine-320.png` })
  await api.dispose()
})
