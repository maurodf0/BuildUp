import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { API, PASSWORD, ip, phone, test } from './setup.ts'

const BENCH = 'base-panca-piana-con-bilanciere'
const day = (n = 0) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
const shot = async (page: Page, name: string) => {
  await page.setViewportSize({ width: 320, height: 700 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(320)
  await expect.poll(() => page.locator('.iconify').evaluateAll(all => all.filter(x => getComputedStyle(x).maskImage === 'none' && getComputedStyle(x).backgroundImage === 'none').map(x => x.className)), name).toEqual([])
  await page.setViewportSize({ width: 390, height: 844 })
  if (!process.env.SHOTS) return
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    await page.screenshot({ path: `${process.env.SHOTS}/i-${name}-${colorScheme}.png`, fullPage: true })
  }
  await page.emulateMedia({ colorScheme: 'light' })
}
async function signIn(page: Page, email: string) {
  await page.goto('/')
  await page.getByRole('button', { name: 'Ho già un account' }).click()
  await page.getByLabel('Indirizzo del server').fill(API)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Accedi', exact: true }).click()
}
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigazione principale' }).getByRole('link', { name })
/** Una cliente che si allena da settimane, con gli allenamenti arrivati come dal telefono. */
async function trained(coach: any, playwright: any, kg: string) {
  const person = await playwright.request.newContext({ baseURL: API, extraHTTPHeaders: { 'x-forwarded-for': ip(), 'origin': API } })
  const email = `${randomUUID()}@example.test`
  const post = async (path: string, data: unknown) => expect((await person.post(path, { data })).status(), path).toBe(200)
  await post('/api/auth/sign-up/email', { name: 'Giulia', email, password: PASSWORD })
  await post('/api/v1/invites/accept', { code: coach.code })
  const { program } = await (await person.get('/api/v1/client/state')).json()
  const where = program.content.days.find((d: any) => d.blocks.some((b: any) => b.slots.some((s: any) => s.exerciseId === BENCH)))
  const slotId = where.blocks.flatMap((b: any) => b.slots).find((s: any) => s.exerciseId === BENCH).id
  for (const ago of [36, 29, 22, 15, 8]) {
    const [at, sessionId] = [Date.now() - ago * 86_400_000, randomUUID()]
    const op = () => ({ createdAt: at, opId: randomUUID() })
    await post('/api/v1/client/sync', { operations: [
      { ...op(), kind: 'session.start', entityId: sessionId, payload: { programVersionId: program.id, startedAt: at, snapshot: { day: where, exercises: program.content.exercises } } },
      ...[0, 1, 2].flatMap((setIndex) => {
        const entityId = randomUUID()
        return [{ ...op(), kind: 'set.put', entityId, baseRev: 0, payload: { sessionId, slotId, exerciseId: BENCH, setIndex, weightKg: kg, amount: 8, performedAt: at } }, { ...op(), kind: 'set.detail', entityId, payload: { sessionId, rir: 2, extra: [] } }]
      }),
      { ...op(), kind: 'session.finish', entityId: sessionId, payload: { endedAt: at + 3_600_000, status: 'completed' } },
    ] })
  }
  return { person, email, post }
}

test('cliente: percorso, obiettivo e carico di lavoro, anche senza rete', async ({ browser, coach, playwright }) => {
  const { email } = await trained(coach, playwright, '80')
  const { id } = await coach.post('/api/v1/paths', { name: 'Dodici settimane', weeks: 12, content: { weeklyWorkouts: 3 } })
  await coach.post(`/api/v1/paths/${id}/assign`, { clientIds: [coach.clientId], startsOn: day() })
  await coach.post(`/api/v1/clients/${coach.clientId}/goals`, { kind: 'lift', exerciseId: BENCH, reps: 1, target: '112.5', startsOn: day(), dueOn: day(80) })
  const { context, page } = await phone(browser)
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  await signIn(page, email)
  await expect(page.getByText('Dodici settimane, settimana 1 di 12')).toBeVisible()
  await shot(page, 'oggi')
  await nav(page, 'Progressi').click()
  await expect(page.getByText('112,5 kg')).toBeVisible()
  await expect(page.getByText(/In linea: ora/)).toBeVisible()
  // Con un coach l'obiettivo si legge soltanto.
  await expect(page.getByRole('button', { name: /Elimina l'obiettivo/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Carico di lavoro' })).toBeVisible()
  await page.getByRole('button', { name: 'Sforzo', exact: true }).click()
  await shot(page, 'progressi')
  await context.route(`${API}/**`, route => route.abort('internetdisconnected'))
  await page.reload()
  await expect(page.getByText('112,5 kg')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Carico di lavoro' })).toBeVisible()
  expect(errors).toEqual([])
})

test('da solo: fissa un obiettivo con la virgola, senza rete non lo perde, poi lo elimina', async ({ browser }) => {
  const { context, page } = await phone(browser)
  await page.goto('/')
  await page.getByRole('button', { name: 'Mi alleno da solo' }).click()
  await page.getByLabel('Indirizzo del server').fill(API)
  await page.getByLabel('Nome').fill('Teo')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crea account' }).click()
  await expect(page.getByRole('heading', { name: 'Da dove parti?' })).toBeVisible()
  await nav(page, 'Progressi').click()
  await page.getByRole('button', { name: 'Aggiungi un obiettivo' }).click()
  await page.getByLabel('Cerca un esercizio').fill('panca piana con bil')
  await page.getByRole('dialog').getByRole('button', { name: 'Panca piana con bilanciere' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Continua' }).click()
  const sheet = page.getByRole('dialog', { name: 'Panca piana con bilanciere' })
  await sheet.getByRole('textbox').first().fill('102,5')
  const off = (route: any) => route.abort('internetdisconnected')
  await context.route(`${API}/**`, off)
  await sheet.getByRole('button', { name: 'Salva obiettivo' }).click()
  await expect(sheet.getByRole('alert').or(sheet.getByText(/rete/i)).first()).toBeVisible()
  await expect(sheet.getByRole('textbox').first()).toHaveValue('102,5')
  await context.unroute(`${API}/**`, off)
  await sheet.getByRole('button', { name: 'Salva obiettivo' }).click()
  await expect(sheet).toBeHidden()
  await expect(page.getByText('102,5 kg')).toBeVisible()
  await expect(page.getByText('Si misura dal prossimo allenamento')).toBeVisible()
  await shot(page, 'obiettivo-solo')
  await page.getByRole('button', { name: /Elimina l'obiettivo/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Elimina' }).click()
  await expect(page.getByText('102,5 kg')).toBeHidden()
})

test('cliente: il commento sul video porta al punto esatto e mostra i segni', async ({ browser, coach, playwright }) => {
  const { email, post } = await trained(coach, playwright, '80')
  await post('/api/v1/client/consents', { kind: 'videos', granted: true, textVersion: '2027-01' })
  const { context, page } = await phone(browser)
  const clip = readFileSync(new URL('tecnica.webm', import.meta.url))
  // Manca l'archivio dei file: l'elenco è simulato. Invio e lettura veri sono provati in apps/web/test/files.test.ts.
  await page.route('**/tecnica.webm', (route) => {
    const from = Number(/bytes=(\d+)/.exec(route.request().headers().range ?? '')?.[1] ?? 0)
    return route.fulfill({ status: 206, body: clip.subarray(from), headers: { 'content-type': 'video/webm', 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${clip.length - 1}/${clip.length}` } })
  })
  await context.route(`${API}/api/v1/client/videos`, route => route.request().method() === 'GET'
    ? route.fulfill({ headers: { 'access-control-allow-origin': 'http://localhost:3101', 'access-control-allow-credentials': 'true' }, json: [{ id: randomUUID(), exerciseName: 'Squat con bilanciere', note: 'Scendo abbastanza?', createdAt: new Date().toISOString(), reply: 'Molto meglio della volta scorsa.', repliedAt: new Date().toISOString(), url: 'http://localhost:3101/tecnica.webm', moments: [{ at: 1.3, note: 'Porta il bacino più indietro', shapes: [{ kind: 'angle', points: [[0.44, 1.02], [0.72, 0.99], [0.57, 1.26]] }] }] }] })
    : route.fallback())
  await signIn(page, email)
  await expect(nav(page, 'Progressi')).toBeVisible()
  await page.goto('/tecnica')
  await page.getByRole('button', { name: /0:01,3.*Porta il bacino/ }).click()
  await expect(page.locator('svg text', { hasText: '°' })).toBeVisible()
  expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime)).toBeCloseTo(1.3, 1)
  await shot(page, 'tecnica')
})

test('coach dal telefono: un carico fermo si sblocca e la scheda del cliente cambia', async ({ browser, coach, playwright }) => {
  const { person } = await trained(coach, playwright, '80')
  const { page } = await phone(browser)
  const { user } = await (await coach.api.get('/api/v1/me')).json()
  await signIn(page, user.email)
  await expect(page.getByText(/Carico fermo: Panca piana/)).toBeVisible()
  await shot(page, 'coach-oggi')
  await nav(page, 'Clienti').click()
  await page.getByRole('link', { name: 'Giulia' }).click()
  await expect(page.getByRole('heading', { name: 'Carichi fermi' })).toBeVisible()
  await expect(page.getByText('Ripetizioni che restano, in media: 2.')).toBeVisible()
  await shot(page, 'coach-fermo')
  await page.getByRole('button', { name: /^Sali a 82,5 kg/ }).click()
  await expect(page.getByRole('heading', { name: 'Carichi fermi' })).toBeHidden()
  const { program } = await (await person.get('/api/v1/client/state')).json()
  expect(program.content.days.flatMap((d: any) => d.blocks.flatMap((b: any) => b.slots)).filter((s: any) => s.exerciseId === BENCH).map((s: any) => s.load)).toContain('82.5')
})
