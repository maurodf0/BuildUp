import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import type { Browser, Page } from '@playwright/test'

/** Fuori scheda e senza coach. Server vero: di simulato c'è solo la perdita della rete. */
const API = 'http://localhost:3197'
const PASSWORD = 'una-password-lunga'
const ip = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`
const headers = () => ({ 'x-forwarded-for': ip(), 'origin': API })
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/f-${name}.png` }) }
const phone = async (browser: Browser) => {
  const context = await browser.newContext({ baseURL: 'http://localhost:3101', locale: 'it-IT', viewport: { width: 390, height: 844 }, colorScheme: process.env.DARK ? 'dark' : 'light' })
  const address = ip()
  // Sul telefono i file dell'app sono locali: senza rete manca solo il server.
  const network = { off: false }
  await context.route(`${API}/**`, route => network.off ? route.abort('internetdisconnected') : route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': address } }))
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  return { network, page, errors }
}
const register = async (page: Page, weight?: string) => {
  if (weight) await page.getByLabel('Peso in kg').fill(weight)
  await page.getByTestId('register').click()
}
const drawer = (page: Page) => page.getByRole('dialog')

test('da solo: si iscrive, scrive la scheda da zero, si allena senza rete e tutto arriva una volta sola', async ({ browser, playwright }) => {
  const { page, network, errors } = await phone(browser)
  const email = `${randomUUID()}@example.test`
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Mi alleno da solo' })).toBeVisible()
  await shot(page, 'accesso')
  await page.getByRole('button', { name: 'Mi alleno da solo' }).click()
  await page.getByLabel('Indirizzo del server').fill(API)
  await page.getByLabel('Nome').fill('Teo')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crea account' }).click()
  await expect(page.getByRole('heading', { name: 'Da dove parti?' })).toBeVisible()
  await shot(page, 'vuoto')
  await page.getByRole('link', { name: 'Crea la tua scheda' }).click()
  await page.getByRole('button', { name: 'Nuova scheda' }).click()
  await page.getByRole('button', { name: 'Da zero' }).click()

  // Manca il nome: si dice, e non si perde nulla.
  await page.getByRole('button', { name: 'Salva e usa questa scheda' }).click()
  await expect(page.getByText('Dai un nome alla scheda.')).toBeVisible()
  await page.getByLabel('Nome della scheda').fill('Casa mia')
  await page.getByRole('button', { name: 'Salva e usa questa scheda' }).click()
  await expect(page.getByText('Giorno 1 non ha esercizi')).toBeVisible()
  await page.getByRole('button', { name: 'Aggiungi esercizi' }).click()
  await drawer(page).getByLabel('Cerca un esercizio').fill('panca piana con bil')
  await drawer(page).getByRole('button', { name: 'Panca piana con bilanciere' }).click()
  await drawer(page).getByLabel('Cerca un esercizio').fill('spinta strana')
  await drawer(page).getByRole('button', { name: 'Crea "spinta strana"' }).click()
  await shot(page, 'nuovo-esercizio')
  await drawer(page).getByRole('button', { name: 'Aggiungi esercizio' }).click()
  await drawer(page).getByLabel('Cerca un esercizio').fill('')
  await shot(page, 'scelta')
  await drawer(page).getByRole('button', { name: 'Aggiungi 2 esercizi' }).click()
  await page.getByRole('button', { name: /Panca piana con bilanciere/ }).click()
  await drawer(page).getByLabel('Serie').fill('4')
  await drawer(page).getByLabel('Peso in kg, facoltativo').fill('42,5')
  await shot(page, 'esercizio')
  await drawer(page).getByRole('button', { name: 'Fatto' }).click()
  await expect(page.getByText('8-10, 42,5 kg').or(page.getByText(/4 × .*42,5 kg/))).toBeVisible()

  // Chiudere l'app a metà non perde la bozza.
  await page.reload()
  await page.goto('/schede')
  await page.getByRole('button', { name: /Hai una scheda non salvata/ }).click()
  await expect(page.getByLabel('Nome della scheda')).toHaveValue('Casa mia')
  await shot(page, 'editor')
  network.off = true
  await page.getByRole('button', { name: 'Salva e usa questa scheda' }).click()
  await expect(page.getByRole('heading', { name: 'Giorno 1' })).toBeVisible()

  await page.getByRole('button', { name: 'Inizia allenamento' }).click()
  await expect(page.getByLabel('Peso in kg')).toHaveValue('42,5')
  await register(page)
  await expect(page.getByText('Salvato sul telefono')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Panca piana con bilanciere' })).toBeVisible()
  network.off = false
  await page.evaluate(() => window.dispatchEvent(new Event('online')))

  const api = await playwright.request.newContext({ baseURL: API, extraHTTPHeaders: headers() })
  await api.post('/api/auth/sign-in/email', { data: { email, password: PASSWORD } })
  const state = async () => (await api.get('/api/v1/client/state')).json()
  await expect.poll(async () => (await state()).sessions.flatMap((s: any) => s.sets).length, { timeout: 20_000 }).toBe(1)
  const { program, sessions } = await state()
  expect(program.content.name).toBe('Casa mia')
  expect(program.content.days[0].blocks.map((b: any) => b.slots[0].sets)).toEqual([4, 3])
  expect(sessions[0].sets[0].weightKg).toBe('42.5')

  // Un altro telefono ritrova scheda e allenamento.
  const other = await phone(browser)
  await other.page.goto('/')
  await other.page.getByRole('button', { name: 'Ho già un account' }).click()
  await other.page.getByLabel('Indirizzo del server').fill(API)
  await other.page.getByLabel('Email').fill(email)
  await other.page.getByLabel('Password').fill(PASSWORD)
  await other.page.getByRole('button', { name: 'Accedi', exact: true }).click()
  await expect(other.page.getByRole('button', { name: /Riprendi/ }).or(other.page.getByTestId('register'))).toBeVisible()
  expect([...errors, ...other.errors]).toEqual([])
})

test('fuori scheda: serie ed esercizi in più, allenamento libero, e il giorno previsto non cambia', async ({ browser, playwright }) => {
  const api = await playwright.request.newContext({ baseURL: API, extraHTTPHeaders: headers() })
  const post = async (path: string, data: unknown = {}) => {
    const response = await api.post(path, { data })
    expect(response.status(), path).toBe(200)
    return response.json()
  }
  await post('/api/auth/sign-up/email', { name: 'Marta', email: `${randomUUID()}@example.test`, password: PASSWORD })
  await post('/api/v1/setup', { name: 'Marta Conti' })
  const { id: clientId } = await post('/api/v1/clients', { name: 'Giulia' })
  const template = (await (await api.get('/api/v1/programs')).json()).find((p: any) => p.name.startsWith('Tre'))
  const { id: programId } = await post('/api/v1/programs', { name: 'Forza', clientId, copyOf: template.id })
  await post(`/api/v1/programs/${programId}/publish`)
  const { code } = await post(`/api/v1/clients/${clientId}/invite`)
  const detail = async () => (await api.get(`/api/v1/clients/${clientId}`)).json()

  const { page, network, errors } = await phone(browser)
  await page.goto('/')
  await page.getByRole('button', { name: 'Ho un codice' }).click()
  await page.getByLabel('Indirizzo del server').fill(API)
  await page.getByLabel('Codice d\'invito').fill(code)
  await page.getByRole('button', { name: 'Continua' }).click()
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crea account' }).click()
  await expect(page.getByRole('heading', { name: 'Corpo intero A' })).toBeVisible()
  network.off = true
  await shot(page, 'oggi')

  // Allenamento libero, tutto senza rete.
  await page.getByRole('button', { name: /Allenamento libero/ }).click()
  await drawer(page).getByLabel('Cerca un esercizio').fill('calf')
  await drawer(page).getByRole('listitem').first().getByRole('button').click()
  await drawer(page).getByRole('button', { name: 'Inizia con 1 esercizio' }).click()
  await register(page, '30')
  await expect(page.getByRole('button', { name: 'Aggiungi serie' })).toBeVisible()
  await page.getByRole('button', { name: 'Aggiungi serie' }).click()
  await shot(page, 'libero')
  await page.getByRole('button', { name: /apri l'elenco/ }).click()
  await shot(page, 'elenco')
  await drawer(page).getByRole('button', { name: 'Aggiungi un esercizio' }).click()
  await drawer(page).getByLabel('Cerca un esercizio').fill('plank')
  await drawer(page).getByRole('listitem').first().getByRole('button').click()
  await drawer(page).getByRole('button', { name: 'Aggiungi 1 esercizio' }).dblclick()
  await expect(page.getByRole('heading', { name: 'Plank' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Esercizio 2 di 2, apri l\'elenco' })).toBeVisible()
  await page.getByRole('button', { name: /apri l'elenco/ }).click()
  await drawer(page).getByRole('button', { name: 'Concludi allenamento' }).click()
  await drawer(page).getByRole('button', { name: 'Concludi allenamento' }).click()
  await expect(page).toHaveURL(/riepilogo/)
  await expect(page.getByText('Saltato')).toHaveCount(0)
  await shot(page, 'riepilogo')

  // La sequenza riparte da dove era.
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Corpo intero A' })).toBeVisible()
  network.off = false
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(async () => (await detail()).sessions[0]?.status, { timeout: 20_000 }).toBe('completed')
  const [free] = (await detail()).sessions
  expect(free.programVersionId).toBe(free.id)
  expect(free.sets).toHaveLength(1)
  expect(free.snapshot.day.blocks).toHaveLength(2)
  expect(free.snapshot.day.blocks[0].slots[0].sets).toBe(4)

  // Riepilogo della settimana.
  await page.getByRole('link', { name: 'La tua settimana' }).click()
  await expect(page.getByText('kg sollevati')).toBeVisible()
  await shot(page, 'settimana')

  // Il coach chiede una recensione e toglie il fuori scheda: il telefono si adegua.
  await post(`/api/v1/clients/${clientId}/review`)
  expect((await api.patch(`/api/v1/clients/${clientId}`, { data: { freeWorkouts: false } })).status()).toBe(200)
  await page.goto('/profilo')
  await page.getByRole('button', { name: 'Sincronizza ora' }).click()
  await page.locator('nav').getByRole('link', { name: 'Oggi' }).click()
  await page.getByRole('link', { name: /Marta Conti ti chiede una recensione/ }).click()
  await page.getByLabel('Come ti trovi?').fill('In due mesi ho imparato a fare lo squat senza paura.')
  await page.getByRole('button', { name: 'Invia a Marta Conti' }).click()
  await expect(page.getByText('Per inviarla serve il tuo consenso.')).toBeVisible()
  await page.getByRole('checkbox').check()
  await shot(page, 'recensione')
  await page.getByRole('button', { name: 'Invia a Marta Conti' }).click()
  await expect(page.getByRole('heading', { name: 'Corpo intero A' })).toBeVisible()
  expect((await detail()).review).toMatchObject({ text: 'In due mesi ho imparato a fare lo squat senza paura.', publishedAt: null })
  await expect(page.getByRole('button', { name: /Allenamento libero/ })).toHaveCount(0)
  expect(errors).toEqual([])
})
