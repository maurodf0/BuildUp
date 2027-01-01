import { randomUUID } from 'node:crypto'
import { expect, test as base } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'

const PASSWORD = 'una-password-lunga'
const ip = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`
const post = async (request: APIRequestContext, path: string, data: unknown = {}) => {
  const response = await request.post(path, { data })
  expect(response.status(), path).toBe(200)
  return response.json()
}
/** Ogni test parte da un coach nuovo, con i modelli di partenza e un cliente. */
const test = base.extend<{ coach: { page: Page, api: APIRequestContext, clientId: string, templates: { id: string, name: string }[] } }>({
  extraHTTPHeaders: async ({ baseURL }, use) => use({ 'x-forwarded-for': ip(), 'origin': baseURL! }),
  coach: async ({ page }, use) => {
    const api = page.request
    await post(api, '/api/auth/sign-up/email', { name: 'Marta', email: `${randomUUID()}@example.test`, password: PASSWORD })
    await post(api, '/api/v1/setup', { name: 'Marta' })
    const { id: clientId } = await post(api, '/api/v1/clients', { name: 'Giulia Ferri' })
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await use({ page, api, clientId, templates: await (await api.get('/api/v1/programs')).json() })
    expect(errors).toEqual([])
  },
})
const newProgram = async (coach: { api: APIRequestContext, page: Page, clientId: string, templates: { id: string, name: string }[] }, template = 0) => {
  const { id } = await post(coach.api, '/api/v1/programs', { name: 'Prova', clientId: coach.clientId, copyOf: coach.templates.find(t => t.name.startsWith(template === 0 ? 'Tre' : 'Quattro'))!.id })
  await coach.page.goto(`/schede/${id}`)
  await expect(coach.page.getByLabel('Nome del giorno 1')).toBeVisible()
  return { id: id as string, read: async () => (await coach.api.get(`/api/v1/programs/${id}`)).json() }
}
const row = (page: Page, n: number) => page.locator('[data-col="sets"]').nth(n)
const saved = (page: Page) => expect(page.getByRole('status').filter({ hasText: /^\s*Salvato\s*$/ })).toBeVisible()
const names = (page: Page, day = 0) => page.locator('[data-day]').nth(day).locator('[data-col="exercise"] > span:first-child').allTextContents()

test('dall\'iscrizione alla scheda pubblicata, solo dall\'interfaccia', async ({ page }) => {
  await page.goto('/accesso?nuovo')
  await page.getByLabel('Nome e cognome').fill('Marta Conti')
  await page.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await page.getByLabel('Password').fill(PASSWORD)
  await page.getByRole('button', { name: 'Crea account' }).first().click()
  await page.getByRole('button', { name: 'Inizia' }).click()
  await page.getByRole('main').getByRole('link', { name: 'Aggiungi', exact: true }).click()
  await page.getByLabel('Nome', { exact: true }).fill('Davide Sala')
  await page.getByRole('button', { name: 'Aggiungi', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Codice QR dell\'invito' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('main').getByRole('button', { name: 'Nuova scheda' }).first().click()
  await page.getByRole('button', { name: /Tre giorni/ }).click()
  await page.getByRole('button', { name: 'Pubblica' }).click()
  await expect(page.getByRole('button', { name: 'Pubblicata' })).toBeDisabled()
})

test('accettazione 6: 4 giorni da 6 esercizi partendo da un modello, tutto da tastiera', async ({ coach }) => {
  const { page } = coach
  const program = await newProgram(coach, 1)
  const started = Date.now()
  await page.getByRole('switch', { name: 'Sforzo, tempo e note' }).click()
  // Personalizza carico e sforzo di tutte le 24 righe, scendendo colonna per colonna.
  for (const [col, value] of [['load', '12,5'], ['effort', '2']] as const) {
    for (let day = 0; day < 4; day++) {
      const cells = page.locator('[data-day]').nth(day).locator(`[data-col="${col}"]`)
      await cells.first().focus()
      for (let i = 0, n = await cells.count(); i < n; i++) {
        await page.keyboard.type(value)
        await page.keyboard.press('Enter')
      }
    }
  }
  await page.getByRole('button', { name: 'Pubblica' }).click()
  await expect(page.getByRole('button', { name: 'Pubblicata' })).toBeVisible()
  test.info().annotations.push({ type: 'durata', description: `${Date.now() - started} ms` })
  const { draft } = await program.read()
  expect(draft.days.map((d: any) => d.blocks.length)).toEqual([6, 6, 6, 6])
  const slots = draft.days.flatMap((d: any) => d.blocks.flatMap((b: any) => b.slots))
  expect(slots.every((s: any) => s.rir === 2)).toBe(true)
  // Accettazione 5: scritto con la virgola, salvato come 12.5, mostrato con la virgola.
  expect(slots.filter((s: any) => s.load).every((s: any) => s.load === '12.5')).toBe(true)
  await page.reload()
  await expect(page.locator('[data-col="load"]').first()).toHaveValue('12,5')
})

test('aggiunta rapida, celle non valide, annulla e ripeti', async ({ coach }) => {
  const { page } = coach
  const program = await newProgram(coach)
  const add = page.getByLabel('Aggiungi un esercizio a Corpo intero A')
  await add.fill('panca incl manu 4x8-10 22,5')
  await add.press('Enter')
  expect((await names(page)).at(-1)).toBe('Panca inclinata con manubri')
  await expect(add).toBeFocused()
  await add.fill('spinta strana 3x5')
  await page.getByRole('option', { name: 'Crea "spinta strana"' }).click()
  await expect.poll(async () => (await names(page)).at(-1)).toBe('Spinta strana')

  await row(page, 0).fill('99')
  await row(page, 0).press('Enter')
  await expect(page.getByText('Da 1 a 20')).toBeVisible()
  await page.getByRole('button', { name: 'Pubblica' }).click()
  await expect(page.getByText('Correggi le celle in rosso prima di pubblicare.').first()).toBeVisible()
  await row(page, 0).fill('5')
  await row(page, 0).press('Enter')
  await page.keyboard.press('Control+z')
  await expect(row(page, 0)).toHaveValue('3')
  await page.keyboard.press('Control+Shift+z')
  await expect(row(page, 0)).toHaveValue('5')
  await saved(page)
  const { draft } = await program.read()
  expect(draft.days[0].blocks[0].slots[0].sets).toBe(5)
  expect(draft.days[0].blocks.at(-2).slots[0]).toMatchObject({ sets: 4, target: { min: 8, max: 10 }, load: '22.5' })
})

test('modifica multipla, superserie, spostamento, duplica ed elimina da tastiera', async ({ coach }) => {
  const { page } = coach
  await newProgram(coach)
  const before = await names(page)
  await row(page, 0).focus()
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+ArrowDown')
  await expect(page.getByRole('toolbar').getByText('3 righe')).toBeVisible()
  await page.keyboard.type('6')
  await page.keyboard.press('Tab')
  for (const i of [0, 1, 2]) await expect(row(page, i)).toHaveValue('6')
  await expect(row(page, 3)).toHaveValue('3')
  await row(page, 0).focus()
  await page.keyboard.press('Control+g')
  await expect(page.getByText('Circuito')).toBeVisible()
  await page.keyboard.press('Control+Shift+g')
  await expect(page.getByText('Circuito')).toBeHidden()
  await page.keyboard.press('Escape')
  await row(page, 0).focus()
  await page.keyboard.press('Alt+ArrowDown')
  await expect.poll(() => names(page)).toEqual([before[1], before[0], ...before.slice(2)])
  await expect(row(page, 1)).toBeFocused()
  await page.keyboard.press('Control+d')
  await expect.poll(() => names(page)).toEqual([before[1], before[0], before[0], ...before.slice(2)])
  await page.keyboard.press('Control+Backspace')
  await expect.poll(async () => (await names(page)).length).toBe(6)
})

test('copia e incolla tra due schede', async ({ coach }) => {
  const { page } = coach
  await newProgram(coach)
  const [first, second] = await names(page)
  await row(page, 0).focus()
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Control+c')
  await expect(page.getByText('Copiate 2 righe').first()).toBeVisible()
  await newProgram(coach, 1)
  await row(page, 0).focus()
  await page.keyboard.press('Control+v')
  await expect.poll(async () => (await names(page)).slice(1, 3)).toEqual([first, second])
})

test('trascinamento tra giorni', async ({ coach }) => {
  const { page } = coach
  await newProgram(coach)
  const [moved] = await names(page)
  const target = page.locator('[data-day]').nth(1).locator('[data-col="handle"]').first()
  await page.locator('[data-col="handle"]').first().dragTo(target, { targetPosition: { x: 10, y: 3 } })
  await expect.poll(async () => (await names(page, 1))[0]).toBe(moved)
  expect(await names(page)).not.toContain(moved)
})

test('settimane: duplica, modifica solo la nuova, elimina', async ({ coach }) => {
  const { page } = coach
  const program = await newProgram(coach)
  await page.getByRole('button', { name: 'Azioni sulla settimana' }).click()
  await page.getByRole('menuitem', { name: 'Duplica la settimana 1', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Settimana 2' })).toHaveAttribute('aria-pressed', 'true')
  await row(page, 0).fill('5')
  await row(page, 0).press('Enter')
  await saved(page)
  const { draft } = await program.read()
  expect(draft.days).toHaveLength(6)
  expect(draft.days.filter((d: any) => d.week === 1)[0].blocks[0].slots[0].sets).toBe(3)
  expect(draft.days.filter((d: any) => d.week === 2)[0].blocks[0].slots[0].sets).toBe(5)
})

test('senza rete il lavoro resta e si salva da solo quando torna', async ({ coach, context }) => {
  const { page } = coach
  const program = await newProgram(coach)
  await context.setOffline(true)
  await row(page, 0).fill('7')
  await row(page, 0).press('Enter')
  await expect(page.getByText('Non salvato, nuovo tentativo tra poco')).toBeVisible()
  await context.setOffline(false)
  await saved(page)
  expect((await program.read()).draft.days[0].blocks[0].slots[0].sets).toBe(7)
})

test('risposta persa dal server: il nostro stesso salvataggio non diventa un conflitto', async ({ coach }) => {
  const { page } = coach
  const program = await newProgram(coach)
  let lost = 0
  await page.route('**/draft', async (route) => {
    if (lost++) return route.continue()
    await route.fetch()
    await route.abort()
  })
  await row(page, 0).fill('8')
  await row(page, 0).press('Enter')
  await saved(page)
  await expect(page.getByRole('alert')).toBeHidden()
  await row(page, 0).fill('9')
  await row(page, 0).press('Enter')
  await saved(page)
  await expect.poll(async () => (await program.read()).draft.days[0].blocks[0].slots[0].sets).toBe(9)
})

test('due finestre: nessuna versione va persa', async ({ coach, context }) => {
  const { page } = coach
  const program = await newProgram(coach)
  const other = await context.newPage()
  await other.goto(page.url())
  await row(other, 0).fill('4')
  await row(other, 0).press('Enter')
  await saved(other)
  await row(page, 0).fill('6')
  await row(page, 0).press('Enter')
  await expect(page.getByText('è stata modificata in un\'altra finestra')).toBeVisible()
  await page.getByRole('button', { name: 'Salva la mia come copia' }).click()
  await expect(page.getByLabel('Nome della scheda')).toHaveValue('Prova (copia)')
  await expect(row(page, 0)).toHaveValue('6')
  expect((await program.read()).draft.days[0].blocks[0].slots[0].sets).toBe(4)
})

test('accettazione 7: aprire l\'indirizzo di un cliente altrui non mostra nulla', async ({ coach, browser, baseURL }) => {
  const stranger = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-for': ip(), 'origin': baseURL! } })
  await post(stranger.request, '/api/auth/sign-up/email', { name: 'Bruno', email: `${randomUUID()}@example.test`, password: PASSWORD })
  await post(stranger.request, '/api/v1/setup', { name: 'Bruno' })
  const page = await stranger.newPage()
  await page.goto(`/clienti/${coach.clientId}`)
  await expect(page.getByText('Non trovato')).toBeVisible()
  await expect(page.getByText('Giulia')).toBeHidden()
  await stranger.close()
})

test('calorie: si pareggiano, si inviano, si aggiornano e resta lo storico', async ({ coach }) => {
  const { page } = coach
  await page.goto(`/clienti/${coach.clientId}?vista=calorie`)
  await page.getByLabel('Calorie al giorno').fill('2200')
  await page.getByLabel('Proteine').fill('130')
  await page.getByLabel('Grassi').fill('70')
  await page.getByRole('button', { name: 'Pareggia con i carboidrati' }).click()
  await expect(page.getByLabel('Carboidrati')).toHaveValue('263')
  await expect(page.getByText('i conti tornano')).toBeVisible()
  await page.getByRole('button', { name: 'Invia all\'app' }).click()
  await expect(page.getByRole('button', { name: 'Aggiorna nell\'app' })).toBeDisabled()
  await page.getByLabel('Calorie al giorno').fill('1100')
  await expect(page.getByRole('alert')).toContainText('medico')
  await page.getByLabel('Calorie al giorno').fill('2000')
  await page.getByRole('button', { name: 'Aggiorna nell\'app' }).click()
  await expect(page.getByRole('heading', { name: 'Obiettivi precedenti' })).toBeVisible()
  await page.getByRole('link', { name: 'Panoramica' }).click()
  await expect(page.getByText('2.000 kcal')).toBeVisible()
})

test('check: domande pronte, numero con unità, invio al cliente', async ({ coach }) => {
  const { page } = coach
  await page.goto('/check')
  await page.getByRole('button', { name: 'Nuovo check' }).click()
  await page.getByLabel('Nome', { exact: true }).fill('Mensile')
  await page.getByRole('button', { name: 'Passi al giorno' }).click()
  await page.getByRole('button', { name: 'Stress' }).click()
  await expect(page.getByLabel('Unità')).toHaveValue('passi')
  await page.getByRole('button', { name: 'Salva', exact: true }).click()
  await expect(page.getByRole('button', { name: /Mensile/ })).toContainText('2 domande')
  await page.goto(`/clienti/${coach.clientId}?vista=check`)
  await page.getByRole('button', { name: 'Chiedi un check' }).click()
  await page.getByRole('button', { name: 'Invia', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'In attesa' })).toBeVisible()
  await page.goto('/check')
  await expect(page.getByRole('heading', { name: 'Non ancora compilati' })).toBeVisible()
})

test('incolla la scheda: controllo dei nomi, superserie, esercizio nuovo e salvataggio per il cliente', async ({ coach }) => {
  const { page, api, clientId } = coach
  await page.goto(`/clienti/${clientId}`)
  await page.getByRole('main').getByRole('button', { name: 'Nuova scheda' }).first().click()
  await page.getByRole('link', { name: /Incolla la scheda/ }).click()
  await expect(page.getByText('Per Giulia Ferri')).toBeVisible()
  await page.getByLabel('Testo della scheda').fill('Forza\nGiorno A\nPanca piana con bilanciere 4x8-10 82,5 kg rec 2\'\nA1) Croci ai cavi 3x12\nA2) Mossa di Marta 3x15 rec 60\nGiorno B\nSquat 5x5 100\nBere acqua')
  await expect(page.getByText('2 giorni e 4 esercizi').last()).toBeVisible()
  await expect(page.getByText('Non è in libreria')).toBeVisible()
  await expect(page.getByText('1 riga non letta')).toBeVisible()
  await page.getByLabel('Esercizio per Squat').click()
  await page.getByRole('option', { name: 'Front squat' }).first().click()
  await expect(page.getByLabel('Esercizio per Squat')).toHaveText(/Front squat/)
  await page.getByRole('button', { name: 'Crea la scheda' }).click()
  await expect(page.getByLabel('Nome del giorno 2')).toBeVisible()
  const { draft, clientId: owner } = await (await api.get(`/api/v1/programs/${page.url().split('/').at(-1)}`)).json()
  expect(owner).toBe(clientId)
  expect(draft.name).toBe('Forza')
  expect(draft.days.map((d: { blocks: { restSeconds: number, slots: { load?: string }[] }[] }) => d.blocks.map(b => [b.slots.length, b.restSeconds, b.slots[0]!.load]))).toEqual([[[1, 120, '82.5'], [2, 60, undefined]], [[1, 90, '100']]])
  expect((await (await api.get('/api/v1/exercises')).json()).filter((e: { own: boolean }) => e.own).map((e: { name: string }) => e.name)).toEqual(['Mossa di Marta'])
  await page.getByRole('button', { name: 'Pubblica' }).click()
  await expect(page.getByRole('button', { name: 'Pubblicata' })).toBeDisabled()
})

test('anni di pesate importate: nessuno spazio vuoto sotto il grafico, e il valore impossibile è segnalato', async ({ coach }) => {
  const { page, clientId } = coach
  await page.route(`**/api/v1/clients/${clientId}`, async (route) => {
    const response = await route.fetch()
    const measurements = Array.from({ length: 900 }, (_, i) => ({ id: String(i), kind: 'weight', value: i === 500 ? '51' : String(68 + (i % 7) / 10), measuredOn: new Date(Date.UTC(2024, 5, 1 + i)).toISOString().slice(0, 10) }))
    await route.fulfill({ response, json: { ...await response.json(), measurements } })
  })
  for (const view of ['calorie', 'progressi', 'panoramica']) {
    await page.goto(`/clienti/${clientId}?vista=${view}`)
    await expect(page.getByText(/Escluso dal grafico.*51 kg/)).toBeVisible()
    // L'ultimo contenuto visibile deve stare vicino al fondo della pagina.
    expect(await page.evaluate(() => document.documentElement.scrollHeight), view).toBeLessThan(1900)
  }
})

test('editor: la striscia porta al giorno, la libreria aggiunge lì, e si vede cosa resta da pubblicare', async ({ coach }) => {
  const { page } = coach
  await newProgram(coach, 1)
  const strip = page.getByRole('navigation', { name: 'Giorni della settimana' }).getByRole('button')
  await expect(strip).toHaveCount(4)
  await expect(strip.first()).toHaveAttribute('aria-current', 'true')
  await expect(strip.first()).toContainText(/6 esercizi, circa \d+ min/)
  await page.getByRole('button', { name: 'Pubblica' }).click()
  await expect(page.getByRole('button', { name: 'Pubblicata' })).toBeDisabled()
  await strip.last().click()
  await expect(page.locator('[data-day]').last()).toBeInViewport()
  await expect(strip.last()).toHaveAttribute('aria-current', 'true')
  const before = (await names(page, 3)).length
  await page.getByRole('searchbox', { name: 'Cerca un esercizio' }).fill('croci ai cavi')
  await page.getByRole('complementary').getByRole('button', { name: 'Croci ai cavi' }).click()
  await expect.poll(async () => (await names(page, 3)).length).toBe(before + 1)
  await expect(page.getByText('vede ancora la versione precedente')).toBeVisible()
  await page.getByRole('button', { name: 'Pubblica' }).click()
  await expect(page.getByText('vede ancora la versione precedente')).toHaveCount(0)
})

test('editor: libreria con un tocco, serie scritte tutte insieme, settimana dopo con carichi aumentati', async ({ coach }) => {
  const { page, clientId, api } = coach
  const { id } = await post(api, '/api/v1/programs', { name: 'Veloce', clientId })
  await page.goto(`/schede/${id}`)
  await page.getByRole('combobox', { name: 'Muscolo' }).click()
  await page.getByRole('option', { name: 'Petto' }).click()
  await page.getByRole('button', { name: 'Panca piana con bilanciere' }).click()
  await page.getByRole('button', { name: 'Croci ai cavi' }).click()
  await expect(page.getByLabel('Nome del giorno 1')).toBeVisible()
  await row(page, 0).fill('4x8-10 82,5')
  await row(page, 0).press('Enter')
  await expect(page.locator('[data-col="load"]').first()).toHaveValue('82,5')
  await expect(page.locator('[data-col="reps"]').first()).toHaveValue('8-10')
  await expect(page.locator('[data-col="tempo"]')).toHaveCount(0)
  await page.getByRole('button', { name: 'Azioni sulla settimana' }).click()
  await page.getByRole('menuitem', { name: /aumenta i carichi/ }).click()
  await expect(page.locator('[data-col="load"]').first()).toHaveValue('85')
  await saved(page)
})

test('calorie: ciclizzazione, media della settimana e integrazione arrivano intere', async ({ coach }) => {
  const { page, api, clientId } = coach
  await page.goto(`/clienti/${clientId}?vista=calorie`)
  await page.getByRole('button', { name: 'Ciclizza i carboidrati' }).click()
  await page.getByLabel('Porta la media a').fill('2300')
  await page.getByRole('button', { name: 'Applica' }).click()
  await expect(page.getByText(/^2\.(29|30)\d kcal$/).first()).toBeVisible()
  await page.getByRole('button', { name: 'Aggiungi un integratore' }).click()
  await page.getByLabel('Nome', { exact: true }).fill('Creatina')
  await page.getByLabel('Quantità').fill('3 g')
  await page.getByLabel('Acqua al giorno').fill('2.5')
  await page.getByRole('button', { name: 'Invia all\'app' }).click()
  await expect(page.getByRole('button', { name: 'Aggiorna nell\'app' })).toBeDisabled()
  const [now] = (await (await api.get(`/api/v1/clients/${clientId}`)).json()).nutrition
  expect(now.plan).toMatchObject({ mode: 'week', water: 2.5, supplements: [{ name: 'Creatina', dose: '3 g' }] })
  expect(Math.abs(now.kcal - 2300)).toBeLessThan(5)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Diverso per giorno' })).toHaveAttribute('aria-pressed', 'true')
})

test('calorie: cambiare idea tra i modi riporta i numeri di partenza, e ciò che si scrive conta nella media', async ({ coach }) => {
  const { page, clientId } = coach
  await page.goto(`/clienti/${clientId}?vista=calorie`)
  const mode = (name: string) => page.getByRole('button', { name, exact: true }).click()
  const kcal = page.getByLabel('Calorie al giorno', { exact: true })
  const all = async () => Promise.all(['Calorie al giorno', 'Proteine', 'Carboidrati', 'Grassi'].map(x => page.getByLabel(x, { exact: true }).inputValue()))
  await kcal.fill('2180')
  await page.getByLabel('Proteine', { exact: true }).fill('150')
  const start = await all()
  // Prima tornava la giornata con più carboidrati, e a ogni giro le calorie salivano.
  for (let i = 0; i < 3; i++) {
    await mode('Ciclizza i carboidrati')
    await mode('Ciclizza i carboidrati')
    await expect(page.getByLabel('Calorie al giorno, Carboidrati alti')).not.toHaveValue('2180')
    await mode('Uguale ogni giorno')
    expect(await all()).toEqual(start)
  }
  await mode('Ciclizza i carboidrati')
  await mode('Giorni on e off')
  await expect(page.getByLabel('Calorie al giorno, Giorno on')).toHaveValue('2180')
  await mode('Diverso per giorno')
  await expect(page.getByLabel('Calorie al giorno, Carboidrati alti')).toBeVisible()
  await mode('Uguale ogni giorno')
  expect(await all()).toEqual(start)
  // Da qui i numeri sono cambiati: torna la loro media, non quella vecchia.
  await mode('Giorni on e off')
  await page.getByLabel('Calorie al giorno, Giorno on').fill('2800')
  await page.getByLabel('Calorie al giorno, Giorno off').fill('2100')
  await mode('Uguale ogni giorno')
  await expect(kcal).toHaveValue('2400')
})

test('progressione: una regola per tutta la scheda, salvata e tolta', async ({ coach }) => {
  const { page } = coach
  const program = await newProgram(coach)
  await row(page, 0).click()
  await page.getByRole('combobox', { name: 'Progressione automatica' }).click()
  await page.getByRole('option', { name: 'Tutte le serie a 8' }).click()
  await page.getByLabel('Aumento in kg').fill('1,25')
  await page.getByLabel('Aumento in kg').press('Enter')
  await page.getByRole('button', { name: 'Usa questa regola in tutta la scheda' }).click()
  await saved(page)
  const slots = (await program.read()).draft.days.flatMap((d: any) => d.blocks).flatMap((b: any) => b.slots)
  expect(slots[0].progression).toEqual({ step: '1.25', when: 'top' })
  expect(slots.filter((s: any) => s.progression).length).toBeGreaterThan(12)
  // Il plank non ha un carico da aumentare.
  expect(slots.some((s: any) => !s.progression)).toBe(true)
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Scarica in PDF' }).click()
  expect((await download).suggestedFilename()).toBe('prova.pdf')
})

test('pacchetto: sedute, importo con la virgola, saldo e obiettivi giornalieri', async ({ coach }) => {
  const { page, api, clientId } = coach
  const read = async () => (await api.get(`/api/v1/clients/${clientId}`)).json()
  await page.goto(`/clienti/${clientId}?vista=note`)
  await page.getByRole('button', { name: 'Nuovo pacchetto' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nome').fill('2 sedute')
  await dialog.getByLabel('Numero di sedute').fill('2')
  await dialog.getByLabel('Prezzo').fill('120,50')
  await dialog.getByLabel('Già pagato').fill('20')
  await dialog.getByRole('button', { name: 'Salva pacchetto' }).click()
  await expect(page.getByText('100,5 € da ricevere')).toBeVisible()
  await page.getByRole('button', { name: 'Segna una seduta' }).click()
  await expect(page.getByText('Sta per finire')).toBeVisible()
  await page.getByRole('button', { name: 'Segna una seduta' }).click()
  await expect(page.getByText('Terminato')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Segna una seduta' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Segna come pagato' }).click()
  await expect(page.getByText('Pagato', { exact: true })).toBeVisible()
  expect((await read()).packages).toMatchObject([{ price: '120.5', paid: '120.5', sessions: 2 }])
  await page.goto('/')
  // In Oggi ogni persona compare una volta sola, con ciò che la riguarda; il filtro restringe l'elenco.
  const todo = page.getByRole('region', { name: 'Da fare' })
  await expect(todo.getByText('2 sedute, terminato')).toBeVisible()
  await expect(todo.getByRole('link', { name: 'Giulia Ferri', exact: true })).toHaveCount(1)
  await page.goto(`/clienti/${clientId}?vista=abitudini`)
  await page.getByLabel('Passi').fill('8000')
  await page.getByLabel('Sonno').fill('7.5')
  await page.getByRole('button', { name: 'Salva obiettivi' }).click()
  await expect.poll(async () => (await read()).habits).toEqual({ steps: 8000, sleep: 450, water: null })
})
