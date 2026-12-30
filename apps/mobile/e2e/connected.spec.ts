import { randomUUID } from 'node:crypto'
import { MOMENTS } from '@buildup/shared'
import { expect, test as base } from '@playwright/test'
import type { APIRequestContext, Browser, Page, Route } from '@playwright/test'

/** App e server veri, collegati: qui non c'è nulla di simulato tranne la perdita della rete. */
const API = 'http://localhost:3197'
const PASSWORD = 'una-password-lunga'
const ip = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`

interface Coach { api: APIRequestContext, clientId: string, programId: string, code: string, detail: () => Promise<any>, post: (path: string, data?: unknown) => Promise<any> }
const test = base.extend<{ coach: Coach, plan: string }>({
  plan: ['Tre', { option: true }],
  coach: async ({ playwright, plan }, use) => {
    const api = await playwright.request.newContext({ baseURL: API, extraHTTPHeaders: { 'x-forwarded-for': ip(), 'origin': API } })
    const post = async (path: string, data: unknown = {}) => {
      const response = await api.post(path, { data })
      expect(response.status(), path).toBe(200)
      return response.json()
    }
    await post('/api/auth/sign-up/email', { name: 'Marta', email: `${randomUUID()}@example.test`, password: PASSWORD })
    await post('/api/v1/setup', { name: 'Marta Conti' })
    const { id: clientId } = await post('/api/v1/clients', { name: 'Giulia' })
    const template = (await (await api.get('/api/v1/programs')).json()).find((p: any) => p.name.startsWith(plan))
    const { id: programId } = await post('/api/v1/programs', { name: 'Forza', clientId, copyOf: template.id })
    await post(`/api/v1/programs/${programId}/publish`)
    const { code } = await post(`/api/v1/clients/${clientId}/invite`)
    await use({ api, clientId, programId, code, post, detail: async () => (await api.get(`/api/v1/clients/${clientId}`)).json() })
    await api.dispose()
  },
})
const phone = async (browser: Browser) => {
  const context = await browser.newContext({ baseURL: 'http://localhost:3101', locale: 'it-IT', viewport: { width: 390, height: 844 } })
  // Un indirizzo diverso per ogni telefono di prova, altrimenti scatta il limite di richieste.
  const address = ip()
  await context.route(`${API}/**`, route => route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': address } }))
  return { context, page: await context.newPage() }
}
async function join(page: Page, code: string, email = `${randomUUID()}@example.test`, day = 'Corpo intero A') {
  await page.goto('/')
  await page.getByRole('button', { name: 'Ho un codice' }).click()
  await page.getByLabel('Indirizzo del server').fill(API)
  await page.getByLabel('Codice d\'invito').fill(code)
  await page.getByRole('button', { name: 'Continua' }).click()
  await expect(page.getByRole('heading', { name: 'Marta Conti ti ha invitato' })).toBeVisible()
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crea account' }).click()
  await expect(page.getByRole('heading', { name: day })).toBeVisible()
  return email
}
const place = (page: Page) => page.evaluate(() => `${document.querySelector('h1')?.textContent} ${document.querySelector('[data-testid=register]')?.textContent}`)
const register = async (page: Page) => {
  await expect(page.getByTestId('register')).toBeVisible()
  const before = await place(page)
  await page.getByTestId('register').click()
  await expect.poll(() => place(page)).not.toBe(before)
}

test('accettazioni 2 e 3: offline, scheda modificata dal coach, poi tutto arriva una volta sola', async ({ coach, browser }) => {
  const { page, context } = await phone(browser)
  await join(page, coach.code)
  await page.getByRole('button', { name: 'Inizia allenamento' }).click()
  await page.getByLabel('Peso in kg').fill('12,5')
  await context.setOffline(true)
  for (let i = 0; i < 9; i++) {
    if (await page.getByLabel('Peso in kg').isVisible() && !await page.getByLabel('Peso in kg').inputValue()) await page.getByLabel('Peso in kg').fill('20')
    await register(page)
  }
  await expect(page.getByText('Salvato sul telefono')).toBeVisible()
  expect((await coach.detail()).sessions.flatMap((s: any) => s.sets)).toHaveLength(0)

  // Il coach cambia e pubblica la scheda mentre l'allenamento è in corso.
  const program = await (await coach.api.get(`/api/v1/programs/${coach.programId}`)).json()
  const draft = structuredClone(program.draft)
  draft.days[0].blocks[0].slots[0].sets = 7
  draft.days[0].name = 'Nuovo nome'
  expect((await coach.api.put(`/api/v1/programs/${coach.programId}/draft`, { data: { baseRev: program.draftRev, draft, endsOn: null } })).status()).toBe(200)
  await coach.post(`/api/v1/programs/${coach.programId}/publish`)

  // La prima risposta si perde per strada: il telefono rimanda le stesse operazioni.
  let lost = false
  await context.route(`${API}/api/v1/client/sync`, async (route) => {
    if (lost) return route.fallback()
    lost = true
    await route.fetch()
    await route.abort()
  })
  await context.setOffline(false)
  await expect.poll(async () => (await coach.detail()).sessions[0]?.sets.length, { timeout: 20_000 }).toBe(9)
  await expect(page.getByText('Sincronizzato')).toBeVisible({ timeout: 20_000 })
  const { sessions } = await coach.detail()
  expect(sessions).toHaveLength(1)
  expect(sessions[0].sets).toHaveLength(9)
  expect(sessions[0].sets[0].weightKg).toBe('12.5')
  // La sessione aperta conserva la scheda con cui è iniziata.
  expect(sessions[0].snapshot.day).toMatchObject({ name: 'Corpo intero A' })
  await page.getByRole('button', { name: /apri l'elenco/ }).click()
  await expect(page.getByRole('dialog').getByText('3 di 3').first()).toBeVisible()
  await context.close()
})

test('conflitto tra due telefoni: sceglie il cliente', async ({ coach, browser }) => {
  const one = await phone(browser)
  const email = await join(one.page, coach.code)
  await one.page.getByRole('button', { name: 'Inizia allenamento' }).click()
  await one.page.getByLabel('Peso in kg').fill('60')
  await register(one.page)
  await expect(one.page.getByText('Sincronizzato')).toBeVisible()

  const two = await phone(browser)
  await two.page.goto('/')
  await two.page.getByRole('button', { name: 'Ho già un account' }).click()
  await two.page.getByLabel('Indirizzo del server').fill(API)
  await two.page.getByLabel('Email').fill(email)
  await two.page.getByLabel('Password').fill(PASSWORD)
  await two.page.getByRole('button', { name: 'Accedi' }).click()
  await two.page.getByRole('button', { name: 'Riprendi allenamento' }).click()

  const edit = async (page: Page, weight: string) => {
    await page.getByRole('button', { name: /Modifica serie 1/ }).click()
    await page.getByLabel('Peso in kg').fill(weight)
    await page.getByRole('button', { name: 'Salva modifica' }).click()
    await expect(page.getByRole('button', { name: new RegExp(`Modifica serie 1: ${weight}`) })).toBeVisible()
  }
  await one.context.setOffline(true)
  await edit(one.page, '62,5')
  await edit(one.page, '70')
  await edit(two.page, '65')
  await expect.poll(async () => (await coach.detail()).sessions[0].sets[0].weightKg).toBe('65')
  await one.context.setOffline(false)
  await expect(one.page.getByText('Da controllare nel profilo')).toBeVisible({ timeout: 20_000 })
  expect((await coach.detail()).sessions[0].sets[0].weightKg).toBe('65')
  await one.page.getByRole('link', { name: 'Torna a oggi' }).click()
  await one.page.getByRole('link', { name: 'Profilo' }).click()
  await one.page.getByRole('button', { name: /Su questo telefono 70/ }).click()
  await expect(one.page.getByText('Sincronizzato')).toBeVisible()
  expect((await coach.detail()).sessions[0].sets[0].weightKg).toBe('70')
  await one.context.close()
  await two.context.close()
})

test('check con consenso, risposta del coach, misura e profilo', async ({ coach, browser }) => {
  const [template] = await (await coach.api.get('/api/v1/check-templates')).json()
  await coach.post(`/api/v1/clients/${coach.clientId}/checks`, { templateId: template.id, dueOn: new Date().toISOString().slice(0, 10), everyDays: null })
  const { page, context } = await phone(browser)
  await join(page, coach.code)
  await page.getByRole('link', { name: 'Check' }).click()
  await page.getByRole('link', { name: /Check settimanale/ }).click()
  await page.getByRole('button', { name: 'Acconsento' }).click()
  await page.getByLabel('kg').fill('71,4')
  await page.getByRole('button', { name: 'Invia' }).click()
  await expect(page.getByText('Manca la risposta')).toHaveCount(4)
  const scales = page.getByRole('button', { name: '7', exact: true })
  await scales.nth(0).click()
  await scales.nth(1).click()
  await scales.nth(2).click()
  await page.getByLabel('ore', { exact: true }).fill('7,5')
  await page.getByRole('button', { name: 'No', exact: true }).click()
  await page.getByRole('textbox', { name: 'Cosa vuoi dirmi?' }).fill('Tutto bene')
  // Le risposte non inviate sopravvivono alla chiusura.
  await expect(page.getByText('Salvato sul telefono')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('textbox', { name: 'Cosa vuoi dirmi?' })).toHaveValue('Tutto bene')
  await expect(page.getByLabel('kg')).toHaveValue('71,4')
  await page.getByRole('button', { name: 'Invia' }).click()
  await expect(page.getByRole('heading', { name: 'Inviati' })).toBeVisible()
  const { checks, measurements } = await coach.detail()
  expect(Object.values(checks[0].answers)).toContainEqual({ kind: 'number', value: '7.5' })
  expect(measurements).toMatchObject([{ kind: 'weight' }])
  await coach.post(`/api/v1/checks/${checks[0].id}/reply`, { reply: 'Ottimo lavoro' })

  await page.getByRole('link', { name: 'Profilo' }).click()
  await page.getByRole('button', { name: 'Sincronizza ora' }).click()
  await page.getByRole('link', { name: 'Check' }).click()
  await page.getByRole('link', { name: /Risposta/ }).click()
  await expect(page.getByText('Ottimo lavoro')).toBeVisible()
  await page.getByRole('link', { name: 'Torna ai check' }).click()

  await page.getByRole('link', { name: 'Progressi' }).click()
  await page.getByRole('button', { name: 'Misure' }).click()
  await page.getByRole('button', { name: 'Vita' }).click()
  await page.getByRole('button', { name: 'Aggiungi misura' }).click()
  await page.getByLabel('cm').fill('80,5')
  await page.getByRole('button', { name: 'Salva misura' }).click()
  await expect(page.getByText('80,5 cm').first()).toBeVisible()

  await page.getByRole('link', { name: 'Profilo' }).click()
  await page.getByRole('button', { name: 'Elimina account' }).click()
  await page.getByLabel('Conferma con la password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Elimina per sempre' }).click()
  await expect(page.getByRole('button', { name: 'Ho un codice' })).toBeVisible()
  expect((await coach.api.get(`/api/v1/clients/${coach.clientId}`)).status()).toBe(404)
  await context.close()
})

test('marchio del coach e giorni diversi arrivano nell\'app e restano senza rete', async ({ coach, browser }) => {
  const logo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  expect((await coach.api.put('/api/v1/profile', { data: { brand: { name: 'Marta Conti', accent: '#0f766e', logo }, contact: { phone: '333 1234567', email: '', instagram: '', website: '' } } })).status()).toBe(200)
  const day = (id: string, kcal: number) => ({ id, name: id, kcal, protein: 120, carbs: 200, fat: 70 })
  expect((await coach.api.put(`/api/v1/clients/${coach.clientId}/nutrition`, { data: { kcal: 2000, protein: 120, carbs: 200, fat: 70, note: '', plan: { mode: 'week', days: [day('alto', 2411)], week: Array(7).fill('alto'), water: 2.5, supplements: [{ id: 'c', name: 'Creatina', dose: '3 g', when: MOMENTS[0], days: 'all', note: '' }] } } })).status()).toBe(200)
  const { page, context } = await phone(browser)
  await join(page, coach.code)
  await expect.poll(() => page.evaluate(() => document.documentElement.style.getPropertyValue('--tone'))).toBe('#0f766e')
  // Sul telefono i file dell'app sono già installati: a mancare è solo il server.
  await context.route(`${API}/**`, route => route.abort('internetdisconnected'))
  await page.getByRole('link', { name: 'Calorie' }).first().click()
  await expect(page.getByRole('heading', { name: 'Calorie', level: 1 })).toBeVisible()
  await expect(page.getByText('2.411').first()).toBeVisible()
  const taken = page.getByRole('checkbox', { name: /Creatina/ })
  await taken.click()
  await expect(taken).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByText('Creatina').first()).toBeVisible()
  await context.close()
})

test('calorie: il cliente vede l\'obiettivo del coach, anche senza rete, e i cambi successivi', async ({ coach, browser }) => {
  const set = async (kcal: number) => expect((await coach.api.put(`/api/v1/clients/${coach.clientId}/nutrition`, { data: { kcal, protein: 125, carbs: 245, fat: 69, note: 'Proteine a ogni pasto' } })).status()).toBe(200)
  await set(2100)
  const { page, context } = await phone(browser)
  await join(page, coach.code)
  await expect(page.getByRole('link', { name: /Obiettivo di oggi/ })).toContainText('2.100 kcal')
  // Sul telefono i file dell'app sono dentro l'APK: senza rete manca solo il server.
  const cut = (route: Route) => route.abort('internetdisconnected')
  await context.route(`${API}/**`, cut)
  await page.getByRole('link', { name: 'Calorie', exact: true }).click()
  await expect(page.getByText('2.100', { exact: true })).toBeVisible()
  await expect(page.getByText('245 g', { exact: true })).toBeVisible()
  await expect(page.getByText('Proteine a ogni pasto')).toBeVisible()
  await context.unroute(`${API}/**`, cut)
  await set(1950)
  await page.getByRole('link', { name: 'Profilo' }).click()
  await page.getByRole('button', { name: 'Sincronizza ora' }).click()
  await page.getByRole('link', { name: 'Calorie', exact: true }).click()
  await expect(page.getByText('1.950', { exact: true })).toBeVisible()
  expect((await coach.api.delete(`/api/v1/clients/${coach.clientId}/nutrition`)).status()).toBe(200)
  await page.getByRole('link', { name: 'Profilo' }).click()
  await page.getByRole('button', { name: 'Sincronizza ora' }).click()
  await page.getByRole('link', { name: 'Calorie', exact: true }).click()
  await expect(page.getByText('Qui troverai le calorie')).toBeVisible()
  await context.close()
})

test.describe('accettazioni 1 e 2 insieme', () => {
  test.use({ plan: 'Quattro' })
  test('20 serie offline, app chiusa e riaperta, poi sul server una volta sola', async ({ coach, browser }) => {
    const { page, context } = await phone(browser)
    await join(page, coach.code, undefined, 'Parte alta, forza')
    await page.getByRole('button', { name: 'Inizia allenamento' }).click()
    await context.route(`${API}/**`, route => route.abort())
    const log = async (n: number) => {
      for (let i = 0; i < n; i++) {
        await expect(page.getByTestId('register')).toBeVisible()
        const weight = page.getByLabel('Peso in kg')
        if (await weight.isVisible() && !await weight.inputValue()) await weight.fill('22,5')
        await register(page)
      }
    }
    await log(12)
    await page.reload()
    await expect(page.getByTestId('register')).toBeVisible()
    await log(7)
    // Dopo l'ultima serie non ce n'è un'altra da registrare.
    if (await page.getByLabel('Peso in kg').isVisible() && !await page.getByLabel('Peso in kg').inputValue()) await page.getByLabel('Peso in kg').fill('22,5')
    await page.getByTestId('register').click()
    await expect(page.getByTestId('register')).toBeHidden()
    await expect(page.getByText('Salvato sul telefono')).toBeVisible()
    expect((await coach.detail()).sessions).toHaveLength(0)

    // Per due volte il server riceve tutto ma la risposta si perde.
    let lost = 0
    await context.unroute(`${API}/**`)
    const address = ip()
    await context.route(`${API}/**`, async (route) => {
      const headers = { ...route.request().headers(), 'x-forwarded-for': address }
      if (!route.request().url().endsWith('/client/sync') || route.request().method() !== 'POST' || lost >= 2) return route.continue({ headers })
      lost++
      await route.fetch({ headers })
      await route.abort()
    })
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await expect.poll(async () => { const s = (await coach.detail()).sessions; return s.length === 1 ? s[0].sets.length : 0 }, { timeout: 15_000 }).toBe(20)
    await expect(page.getByText('Sincronizzato')).toBeVisible({ timeout: 20_000 })
    expect(lost).toBe(2)
    const [session, ...others] = (await coach.detail()).sessions
    expect(others).toHaveLength(0)
    expect(new Set(session.sets.map((s: any) => `${s.slotId}:${s.setIndex}`)).size).toBe(20)
    await context.close()
  })
})

test('abitudini: segnate senza rete, restano dopo la chiusura e arrivano al coach', async ({ coach, browser }) => {
  await coach.api.patch(`/api/v1/clients/${coach.clientId}`, { data: { habits: { steps: 8000, sleep: null, water: 2000 } } })
  await coach.post(`/api/v1/clients/${coach.clientId}/packages`, { title: '10 sedute', sessions: 10, price: '400', startsOn: '2026-12-01', endsOn: null })
  const { context, page } = await phone(browser)
  await join(page, coach.code)
  await page.getByRole('link', { name: /Abitudini/ }).click()
  await page.getByRole('button', { name: 'Acconsento' }).click()
  await expect(page.getByRole('button', { name: 'Un bicchiere' })).toBeVisible()
  await context.route(`${API}/**`, route => route.abort())
  await page.getByRole('button', { name: 'Un bicchiere' }).click()
  await expect(page.getByText('0,25 l', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Un bicchiere' }).click()
  await page.getByRole('button', { name: 'Scrivi o correggi: Passi' }).click()
  await page.getByRole('button', { name: 'Aumenta' }).click()
  await page.getByRole('button', { name: 'Salva', exact: true }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.getByText('8.500', { exact: true })).toBeVisible()
  expect((await coach.detail()).daily).toEqual([])
  await page.reload()
  await expect(page.getByText('8.500', { exact: true })).toBeVisible()
  await expect(page.getByText('0,5 l', { exact: true })).toBeVisible()
  await context.unroute(`${API}/**`)
  const address = ip()
  await context.route(`${API}/**`, route => route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': address } }))
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(async () => (await coach.detail()).daily.map((d: any) => `${d.kind} ${d.value}`).sort()).toEqual(['steps 8500', 'water 500'])
  await page.getByRole('link', { name: 'Profilo' }).click()
  await expect(page.getByText('10 sedute rimaste su 10')).toBeVisible()
  expect(await page.locator('main').innerText()).not.toContain('400')
  await context.close()
})

test('drop set, sforzo e fastidio: registrati senza rete, sopravvivono alla chiusura e arrivano al coach', async ({ coach, browser }) => {
  const program = await (await coach.api.get(`/api/v1/programs/${coach.programId}`)).json()
  const draft = structuredClone(program.draft)
  Object.assign(draft.days[0].blocks[0].slots[0], { sets: 2, technique: { kind: 'drop', rounds: 2, percent: 20, seconds: 15, sets: 'last' } })
  expect((await coach.api.put(`/api/v1/programs/${coach.programId}/draft`, { data: { baseRev: program.draftRev, draft, endsOn: null } })).status()).toBe(200)
  await coach.post(`/api/v1/programs/${coach.programId}/publish`)
  const { context, page } = await phone(browser)
  await join(page, coach.code)
  // Il consenso si dà una volta, dalla pagina in cui il cliente racconta da dove parte.
  await page.getByRole('link', { name: /da dove parti/ }).click()
  await page.getByRole('button', { name: 'Acconsento' }).click()
  await page.getByRole('button', { name: 'Mi alleno già' }).click()
  await page.getByRole('group', { name: 'Giorni a settimana' }).getByRole('button', { name: '3' }).click()
  await page.getByLabel(/Infortuni o limiti/).fill('Spalla destra')
  await page.getByRole('button', { name: 'Salva', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Salvato' })).toBeVisible()
  expect((await coach.detail()).person).toMatchObject({ level: 'some', days: 3, injuries: 'Spalla destra' })
  await page.getByRole('link', { name: 'Oggi' }).click()
  await page.getByRole('button', { name: 'Inizia allenamento' }).click()

  await context.route(`${API}/**`, route => route.abort())
  await page.getByLabel('Peso in kg').fill('100')
  await register(page)
  await page.getByRole('button', { name: '2 di riserva' }).click()
  await expect(page.getByText('Quante ripetizioni ti restavano?')).toHaveCount(0)
  const name = await page.locator('h1').textContent()
  await page.getByTestId('register').click()
  await expect(page.getByText('Drop 1 di 2')).toBeVisible()
  await expect(page.getByLabel('Peso in kg')).toHaveValue('80')
  await page.getByTestId('register-mini').click()
  await expect(page.getByText('Drop 2 di 2')).toBeVisible()
  // Chiusura a metà del drop set: si riprende dal secondo.
  await page.reload()
  await expect(page.getByText('Drop 2 di 2')).toBeVisible()
  expect(await page.locator('h1').textContent()).toBe(name)
  await page.getByRole('button', { name: 'Fastidio' }).click()
  await page.getByRole('button', { name: 'Spalla' }).click()
  await page.getByRole('button', { name: /Fa male/ }).click()
  await page.getByRole('button', { name: 'Avvisa il coach' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.getByTestId('register-mini').click()
  // Finite le mini-serie parte il recupero e si passa oltre.
  await expect(page.getByTestId('rest-clock')).toBeVisible()
  await expect(page.locator('h1')).not.toHaveText(name!)
  expect((await coach.detail()).sessions).toEqual([])

  await context.unroute(`${API}/**`)
  const address = ip()
  await context.route(`${API}/**`, route => route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': address } }))
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(async () => (await coach.detail()).pains.length, { timeout: 20_000 }).toBe(1)
  const { sessions: [session], pains } = await coach.detail()
  expect(session.sets).toHaveLength(2)
  expect(session.sets[0]).toMatchObject({ weightKg: '100', rir: 2, extra: [] })
  expect(session.sets[1].extra.map((x: any) => x.weightKg)).toEqual(['80', expect.stringMatching(/^6\d/)])
  expect(pains[0]).toMatchObject({ area: 'shoulder', level: 2, sessionId: session.id })
  await context.close()
})

test('dischi e riscaldamento seguono il peso scritto', async ({ coach, browser }) => {
  const program = await (await coach.api.get(`/api/v1/programs/${coach.programId}`)).json()
  const draft = structuredClone(program.draft)
  const library = await (await coach.api.get('/api/v1/exercises')).json()
  draft.days[0].blocks[0].slots[0].exerciseId = library.find((e: any) => e.equipment === 'bilanciere' && e.loaded).id
  await coach.api.put(`/api/v1/programs/${coach.programId}/draft`, { data: { baseRev: program.draftRev, draft, endsOn: null } })
  await coach.post(`/api/v1/programs/${coach.programId}/publish`)
  await coach.api.patch(`/api/v1/clients/${coach.clientId}`, { data: { phases: { startsOn: new Date().toISOString().slice(0, 10), phases: [{ id: 'a', kind: 'volume', weeks: 4, note: 'Tecnica pulita' }] } } })
  const { context, page } = await phone(browser)
  await join(page, coach.code)
  await expect(page.getByText('Fase: Accumulo, settimana 1 di 4')).toBeVisible()
  await page.getByRole('button', { name: 'Inizia allenamento' }).click()
  await page.getByLabel('Peso in kg').fill('82,5')
  await page.getByRole('button', { name: 'Riscaldamento' }).click()
  await expect(page.getByText('25 + 5 + 1,25 per lato')).toBeVisible()
  await page.getByRole('button', { name: '15 kg' }).click()
  await expect(page.getByText('25 + 5 + 2,5 + 1,25 per lato')).toBeVisible()
  await context.close()
})
