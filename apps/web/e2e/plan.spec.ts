import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { expect, test as base } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'

const ip = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`
const post = async (request: APIRequestContext, path: string, data: unknown = {}) => {
  const response = await request.post(path, { data })
  expect(response.status(), path).toBe(200)
  return response.json()
}
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/h-${name}.png` }) }
const signUp = async (request: APIRequestContext, name: string) => post(request, '/api/auth/sign-up/email', { name, email: `${randomUUID()}@example.test`, password: 'una-password-lunga' })
const test = base.extend<{ api: APIRequestContext }>({
  extraHTTPHeaders: async ({ baseURL }, use) => use({ 'x-forwarded-for': ip(), 'origin': baseURL! }),
  api: async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await signUp(page.request, 'Marta')
    await post(page.request, '/api/v1/setup', { name: 'Marta' })
    await use(page.request)
    expect(errors).toEqual([])
  },
})
const BENCH = 'base-panca-piana-con-bilanciere'
const day = (n = 0) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
/** Un cliente vero, con il suo account: gli allenamenti arrivano come dall'app. */
async function trainee(api: APIRequestContext, playwright: { request: { newContext: (o: object) => Promise<APIRequestContext> } }, baseURL: string) {
  const { id: clientId } = await post(api, '/api/v1/clients', { name: 'Giulia Ferri' })
  const { id } = await post(api, '/api/v1/programs', { name: 'Forza', clientId })
  const slots = [{ id: 'a', exerciseId: BENCH, sets: 3, target: { min: 8, max: 8 }, load: '80', alternatives: [] }]
  expect((await api.put(`/api/v1/programs/${id}/draft`, { data: { baseRev: 1, draft: { name: 'Forza', days: [{ id: 'd1', name: 'Giorno A', week: 1, estimatedMinutes: 1, blocks: [{ id: 'b1', restSeconds: 120, slots }] }] }, endsOn: null } })).status()).toBe(200)
  await post(api, `/api/v1/programs/${id}/publish`)
  const { code } = await post(api, `/api/v1/clients/${clientId}/invite`)
  const person = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'x-forwarded-for': ip(), 'origin': baseURL } })
  await signUp(person, 'Giulia')
  await post(person, '/api/v1/invites/accept', { code })
  const { program } = await (await person.get('/api/v1/client/state')).json()
  const train = async (daysAgo: number, weightKg: string, sets = 3) => {
    const at = Date.now() - daysAgo * 86_400_000
    const sessionId = randomUUID()
    const op = { createdAt: at }
    await post(person, '/api/v1/client/sync', { operations: [
      { ...op, opId: randomUUID(), kind: 'session.start', entityId: sessionId, payload: { programVersionId: program.id, startedAt: at, snapshot: { day: program.content.days[0], exercises: program.content.exercises } } },
      ...Array.from({ length: sets }, (_, setIndex) => setIndex).flatMap((setIndex) => {
        const entityId = randomUUID()
        return [{ ...op, opId: randomUUID(), kind: 'set.put', entityId, baseRev: 0, payload: { sessionId, slotId: 'a', exerciseId: BENCH, setIndex, weightKg, amount: 8, performedAt: at } }, { ...op, opId: randomUUID(), kind: 'set.detail', entityId, payload: { sessionId, rir: 1, extra: [] } }]
      }),
      { ...op, opId: randomUUID(), kind: 'session.finish', entityId: sessionId, payload: { endedAt: at + 3_600_000, status: 'completed' } },
    ] })
  }
  return { clientId, person, train, state: async () => (await person.get('/api/v1/client/state')).json() }
}

test('percorso: si compone, si assegna, la prima scheda parte e la seconda resta bozza', async ({ page, api, playwright, baseURL }) => {
  const { clientId, state } = await trainee(api, playwright, baseURL!)
  await post(api, '/api/v1/check-templates', { name: 'Controllo', questions: [{ id: 'q', label: 'Come va?', kind: 'scale', required: true }] })
  await page.goto('/schede')
  await page.getByRole('link', { name: 'Percorsi' }).click()
  await expect(page.getByText('Nessun percorso')).toBeVisible()
  await page.getByRole('button', { name: 'Nuovo percorso' }).click()
  await page.getByLabel('Nome del percorso').fill('Dodici settimane')
  await page.getByRole('button', { name: 'Aggiungi una scheda' }).click()
  await page.getByRole('button', { name: 'Aggiungi una scheda' }).click()
  await expect(page.getByLabel('Settimana di inizio della scheda 2')).toContainText('Settimana 5')
  await page.getByRole('button', { name: 'Aggiungi un check' }).click()
  await page.getByLabel('Passi').fill('8000')
  await page.getByLabel('Passi').blur()
  await expect(page.getByText('Salvato', { exact: true })).toBeVisible()
  // Accorciarlo troppo non perde nulla: lo dice e aspetta.
  await page.getByLabel('Durata in settimane').fill('3')
  await expect(page.getByRole('alert')).toContainText('Qualcosa parte dopo la fine')
  await expect(page.getByRole('button', { name: 'Assegna' })).toBeDisabled()
  await page.getByLabel('Durata in settimane').fill('10')
  await expect(page.getByText('Salvato', { exact: true })).toBeVisible()
  await shot(page, 'percorso')
  await page.reload()
  await expect(page.getByLabel('Nome del percorso')).toHaveValue('Dodici settimane')
  await expect(page.getByLabel('Durata in settimane')).toHaveValue('10')

  await page.getByRole('button', { name: 'Assegna' }).click()
  const dialog = page.getByRole('dialog', { name: 'Assegna Dodici settimane' })
  await dialog.getByRole('checkbox', { name: 'Giulia Ferri' }).click()
  await dialog.getByLabel('Inizio').fill(day())
  await shot(page, 'assegna')
  await dialog.getByRole('button', { name: 'Assegna a una persona' }).click()
  await expect(dialog).toBeHidden()
  const now = await state()
  expect(now.path).toEqual({ name: 'Dodici settimane', startsOn: day(), weeks: 10 })
  expect(now.checks).toHaveLength(1)
  expect(now.program.content.name).not.toBe('Forza')

  await page.goto(`/clienti/${clientId}?vista=schede`)
  await expect(page.getByText('Settimana 1 di 10')).toBeVisible()
  await expect(page.getByText(/^parte il/).first()).toBeVisible()
  await page.getByRole('button', { name: 'Interrompi' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Interrompi' }).click()
  await expect(page.getByText('Assegna schede, check e obiettivi già pronti')).toBeVisible()
  expect((await state()).path).toBeNull()
})

test('carico fermo e salto di lavoro: il coach li vede in Oggi e sblocca con un tocco', async ({ page, api, playwright, baseURL }) => {
  const { clientId, train, state } = await trainee(api, playwright, baseURL!)
  for (const ago of [36, 29, 22, 15]) await train(ago, '80')
  await train(8, '80', 16)
  await page.goto('/')
  await expect(page.getByText(/Carico fermo: Panca piana/)).toBeVisible()
  await expect(page.getByText(/16 serie, di solito 3/)).toBeVisible()
  await page.getByRole('link', { name: /Carico fermo/ }).click()
  await expect(page.getByRole('heading', { name: 'Un carico fermo' })).toBeVisible()
  await expect(page.getByText('80 × 8 è ancora il meglio, da 5 settimane. Ripetizioni che restano, in media: 1.')).toBeVisible()
  await shot(page, 'fermo')
  await page.getByRole('button', { name: 'Scarica a 72,5 kg' }).click()
  await expect(page.getByRole('heading', { name: 'Un carico fermo' })).toBeHidden()
  const { program, sessions } = await state()
  expect(program.content.days[0].blocks[0].slots[0].load).toBe('72.5')
  expect(sessions[0].snapshot.day.blocks[0].slots[0].load).toBe('80')
  await page.goto(`/clienti/${clientId}?vista=progressi`)
  await expect(page.getByText(/Controlla che l'aumento sia voluto/)).toBeVisible()
  await page.getByRole('group', { name: 'Cosa mostrare' }).getByRole('button', { name: 'Sforzo' }).click()
  await expect(page.getByText('Sforzo medio, da 1 a 10 (RPE)').first()).toBeVisible()
  await shot(page, 'carico')
})

test('obiettivo con una data: si fissa con la virgola, dice a che punto è e si elimina', async ({ page, api, playwright, baseURL }) => {
  const { clientId, train, state } = await trainee(api, playwright, baseURL!)
  await train(3, '80')
  await page.goto(`/clienti/${clientId}?vista=progressi`)
  await page.getByRole('button', { name: 'Nuovo obiettivo' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nuovo obiettivo' })
  await dialog.getByPlaceholder('Cerca l\'esercizio').fill('panca piana con bil')
  await page.keyboard.press('Enter')
  await dialog.getByLabel('Carico', { exact: true }).fill('80')
  await dialog.getByRole('button', { name: 'Salva obiettivo' }).click()
  await expect(page.getByText('È già a questo valore').first()).toBeVisible()
  await dialog.getByLabel('Carico', { exact: true }).fill('112,5')
  await dialog.getByRole('button', { name: 'Salva obiettivo' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.getByText('112,5 kg')).toBeVisible()
  await expect(page.getByText(/In linea: ora/)).toBeVisible()
  expect((await state()).goals).toMatchObject([{ target: 112.5, state: 'ok' }])
  await shot(page, 'obiettivo')
  await page.getByRole('button', { name: /^Elimina l'obiettivo/ }).click()
  await expect(page.getByText('112,5 kg')).toBeHidden()
})

test('commento sul video: si ferma, si disegna un angolo a tocchi e una linea da tastiera', async ({ page, api }) => {
  const { id: clientId } = await post(api, '/api/v1/clients', { name: 'Giulia Ferri' })
  const sent: any[] = []
  // Qui manca l'archivio dei file: il video arriva da disco, tutto il resto è quello vero. L'invio vero è provato in files.test.ts.
  const clip = readFileSync(new URL('tecnica.webm', import.meta.url))
  await page.route('**/tecnica.webm', (route) => {
    const from = Number(/bytes=(\d+)/.exec(route.request().headers().range ?? '')?.[1] ?? 0)
    return route.fulfill({ status: 206, body: clip.subarray(from), headers: { 'content-type': 'video/webm', 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${clip.length - 1}/${clip.length}` } })
  })
  await page.route(`**/api/v1/clients/${clientId}/form-videos`, route => route.fulfill({ json: [{ id: randomUUID(), exerciseName: 'Squat', note: 'Scendo abbastanza?', createdAt: new Date().toISOString(), reply: sent[0]?.reply ?? null, repliedAt: sent[0] ? new Date().toISOString() : null, moments: sent[0]?.moments ?? [], url: '/tecnica.webm' }] }))
  await page.route('**/api/v1/form-videos/*/reply', (route) => { sent.push(route.request().postDataJSON()); return route.fulfill({ json: { ok: true } }) })
  await page.goto(`/clienti/${clientId}?vista=check`)
  await expect(page.getByRole('button', { name: 'Invia commento' })).toBeDisabled()
  const mark = page.getByRole('button', { name: 'Segna questo momento' })
  await expect(mark).toBeEnabled()
  await page.getByLabel('Punto del video').fill('1.3')
  await page.getByRole('button', { name: 'Avanti di un fotogramma' }).click()
  await mark.click()
  await page.getByLabel('Cosa guardare in questo momento').fill('Ginocchia oltre le punte')
  await page.getByRole('button', { name: 'Angolo' }).click()
  const board = page.getByRole('application')
  // Video e strumenti stanno nella stessa finestra: si disegna senza dover scorrere.
  await expect(board).toBeInViewport({ ratio: 1 })
  const box = (await board.boundingBox())!
  for (const [x, y] of [[0.3, 0.5], [0.5, 0.7], [0.7, 0.5]] as const) await page.mouse.click(box.x + box.width * x, box.y + box.height * y)
  await expect(page.locator('svg text', { hasText: '°' })).toBeVisible()
  await page.getByRole('button', { name: 'Linea' }).click()
  await board.press('ArrowLeft')
  await board.press('Enter')
  for (let i = 0; i < 4; i++) await board.press('ArrowDown')
  await board.press('Enter')
  await shot(page, 'video')
  await page.getByRole('button', { name: 'Invia commento' }).click()
  await expect(page.getByText('I momenti che hai segnato')).toBeVisible()
  expect(sent[0]).toMatchObject({ reply: '', moments: [{ note: 'Ginocchia oltre le punte', shapes: [{ kind: 'angle' }, { kind: 'line', points: [[0.48, expect.any(Number)], [0.48, expect.any(Number)]] }] }] })
  expect(sent[0].moments[0].at).toBeCloseTo(1.33, 1)
  await page.getByRole('button', { name: /Guarda a 0:01/ }).click()
  await expect(page.locator('svg text', { hasText: '°' })).toBeVisible()
})
