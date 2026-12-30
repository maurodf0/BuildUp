import { randomUUID } from 'node:crypto'
import { expect, test as base } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'

const ip = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`
const post = async (request: APIRequestContext, path: string, data: unknown = {}) => {
  const response = await request.post(path, { data })
  expect(response.status(), path).toBe(200)
  return response.json()
}
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/g-${name}.png`, fullPage: true }) }
const test = base.extend<{ api: APIRequestContext }>({
  extraHTTPHeaders: async ({ baseURL }, use) => use({ 'x-forwarded-for': ip(), 'origin': baseURL! }),
  api: async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await post(page.request, '/api/auth/sign-up/email', { name: 'Marta Riva', email: `${randomUUID()}@example.test`, password: 'una-password-lunga' })
    await post(page.request, '/api/v1/setup', { name: 'Studio Riva' })
    await use(page.request)
    expect(errors).toEqual([])
  },
})

test('gruppo: persone, incontri che si ripetono, appello e scheda per tutti', async ({ page, api }) => {
  for (const name of ['Giulia Ferri', 'Luca Conti', 'Sara Greco']) await post(api, '/api/v1/clients', { name })
  const { id: templateId } = await post(api, '/api/v1/programs', { name: 'Estate', clientId: null })
  await api.put(`/api/v1/programs/${templateId}/draft`, { data: { baseRev: 1, endsOn: null, draft: { name: 'Estate', days: [{ id: 'd', name: 'Giorno A', week: 1, estimatedMinutes: 1, blocks: [{ id: 'b', restSeconds: 90, slots: [{ id: 's', exerciseId: 'base-plank', sets: 3, target: { min: 30, max: 30 }, alternatives: [] }] }] }] } } })

  await page.goto('/clienti')
  await page.getByRole('navigation', { name: 'Persone e gruppi' }).getByRole('link', { name: 'Gruppi' }).click()
  await page.getByRole('button', { name: 'Nuovo gruppo' }).first().click()
  await page.getByLabel('Nome del gruppo').fill('Preparazione estate')
  await page.getByRole('button', { name: 'Crea il gruppo' }).click()
  await expect(page.getByRole('heading', { name: 'Preparazione estate' })).toBeVisible()

  await page.getByRole('button', { name: 'Scegli le persone' }).click()
  for (const name of ['Giulia Ferri', 'Luca Conti']) await page.getByRole('dialog').getByRole('checkbox', { name }).click()
  await page.getByRole('button', { name: 'Salva 2 persone' }).click()
  await expect(page.getByRole('heading', { name: 'Preparazione estate' }).locator('..')).toContainText('2 persone')

  await page.getByRole('button', { name: 'Nuovo incontro' }).click()
  const dialog = page.getByRole('dialog', { name: 'Nuovo incontro' })
  await dialog.getByLabel('Titolo').fill('Circuito in sala')
  await dialog.getByLabel('Luogo').fill('Sala 2')
  await dialog.getByRole('switch', { name: 'Si ripete ogni settimana' }).click()
  await dialog.getByLabel('Per quante settimane').fill('4')
  await expect(dialog.getByRole('status')).toContainText('4 incontri')
  await dialog.locator('button[aria-pressed=false]').first().click()
  await expect(dialog.getByRole('status')).toContainText('8 incontri')
  await shot(page, 'incontro')
  await dialog.getByRole('button', { name: 'Aggiungi 8 incontri' }).click()
  await expect(page.getByRole('button', { name: 'Mostra gli incontri: 8' })).toBeVisible()

  // Di un incontro lontano si vedono le risposte, l'appello si apre quando è ora.
  await expect(page.getByText('Non ha ancora risposto')).toHaveCount(2)
  const groupId = page.url().split('/').at(-1)
  await post(api, `/api/v1/groups/${groupId}/events`, { title: 'Circuito in sala', minutes: 60, place: 'Sala 2', dates: [Date.now() - 1_800_000] })
  await page.reload()
  await page.getByRole('group', { name: 'Presenza di Giulia Ferri' }).getByRole('button', { name: 'C\'era' }).click()
  await page.getByRole('group', { name: 'Presenza di Luca Conti' }).getByRole('button', { name: 'Assente' }).click()
  await expect(page.getByText('1 presente su 2')).toBeVisible()
  await expect(page.getByText('0 su 1')).toBeVisible()

  await page.getByRole('combobox', { name: 'Scheda del gruppo' }).click()
  await page.getByRole('option', { name: 'Estate' }).click()
  await expect(page.getByText('2 persone non hanno ancora questa scheda.')).toBeVisible()
  await page.getByRole('button', { name: 'Dai la scheda al gruppo' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Applica a 2' }).click()
  await expect(page.getByText('Ce l\'hanno tutti.')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await shot(page, 'gruppo')

  await page.getByRole('button', { name: /^Elimina l'incontro/ }).nth(1).click()
  await page.getByRole('button', { name: 'Questo e i successivi (8)' }).click()
  await expect(page.getByRole('button', { name: /^Elimina l'incontro/ })).toHaveCount(1)
})

test('collaboratore: entra dal link, vede solo i suoi clienti, e il titolare glieli affida', async ({ page, api, browser, baseURL }) => {
  await post(api, '/api/v1/clients', { name: 'Giulia Ferri' })
  await post(api, '/api/v1/clients', { name: 'Luca Conti' })
  await page.goto('/impostazioni')
  await page.getByRole('button', { name: 'Invita un collaboratore' }).click()
  await page.getByRole('dialog').getByLabel('Nome').fill('Paolo Neri')
  await page.getByRole('button', { name: 'Crea l\'invito' }).click()
  const code = (await page.getByTestId('team-code').innerText()).replace('-', '')
  await shot(page, 'invito-squadra')

  const context = await browser.newContext({ baseURL, extraHTTPHeaders: { 'x-forwarded-for': ip() } })
  const other = await context.newPage()
  await other.goto(`/squadra#${code}`)
  await expect(other.getByRole('heading', { name: 'Studio Riva ti invita a collaborare' })).toBeVisible()
  await shot(other, 'squadra')
  await other.getByRole('link', { name: 'Crea account', exact: true }).click()
  await other.getByLabel('Nome').fill('Paolo Neri')
  await other.getByLabel('Email').fill(`${randomUUID()}@example.test`)
  await other.getByLabel('Password').fill('una-password-lunga')
  await other.getByRole('button', { name: 'Crea account', exact: true }).click()
  await other.getByRole('button', { name: 'Entra nello studio' }).click()
  await expect(other.getByRole('navigation', { name: 'Navigazione principale' }).getByRole('link', { name: 'Clienti' })).toBeVisible()
  await expect(other.getByRole('navigation', { name: 'Navigazione principale' }).getByRole('link', { name: 'Crescita' })).toHaveCount(0)
  await other.goto('/crescita')
  await expect(other).toHaveURL('/')
  await other.goto('/clienti')
  await expect(other.getByText('Giulia Ferri')).toHaveCount(0)

  await page.goto('/impostazioni')
  await expect(page.getByText('Paolo Neri', { exact: true })).toBeVisible()
  await shot(page, 'collaboratori')
  await page.goto('/clienti')
  await page.getByRole('link', { name: 'Giulia Ferri' }).click()
  await page.getByRole('button', { name: 'Altre azioni' }).click()
  await page.getByRole('menuitem', { name: 'Modifica i dati' }).click()
  await page.getByRole('combobox', { name: 'Seguito da' }).click()
  await page.getByRole('option', { name: 'Paolo Neri' }).click()
  await expect(page.getByRole('combobox', { name: 'Seguito da' })).toContainText('Paolo Neri')
  await page.goto('/clienti')
  await page.getByRole('group', { name: 'Seguito da' }).getByRole('button', { name: 'Paolo Neri' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Giulia Ferri' })).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'Luca Conti' })).toHaveCount(0)
  await other.reload()
  await other.getByRole('link', { name: 'Giulia Ferri' }).click()
  await expect(other.getByRole('heading', { name: 'Giulia Ferri' })).toBeVisible()

  await page.goto('/impostazioni')
  await page.getByRole('button', { name: 'Togli Paolo Neri dallo studio' }).click()
  await page.getByRole('button', { name: 'Togli dallo studio' }).click()
  await expect(page.getByText('Paolo Neri', { exact: true })).toHaveCount(0)
  await other.goto('/clienti')
  await expect(other).toHaveURL('/benvenuto')
  await context.close()
})

test('aderenza: chi non ha ancora dati non riceve un voto, e si sceglie quanti allenamenti chiedere', async ({ page, api }) => {
  const { id } = await post(api, '/api/v1/clients', { name: 'Giulia Ferri' })
  await page.goto('/clienti')
  await page.getByRole('navigation', { name: 'Persone e gruppi' }).getByRole('link', { name: 'Aderenza' }).click()
  await expect(page.getByText('Non usa ancora l\'app')).toBeVisible()
  await expect(page.getByText('0%')).toHaveCount(0)
  await page.getByRole('link', { name: /Giulia Ferri/ }).click()
  await expect(page).toHaveURL(new RegExp(`/clienti/${id}\\?vista=aderenza`))
  await expect(page.getByRole('heading', { name: 'Nessuna scheda pubblicata' })).toBeVisible()
  await page.getByRole('combobox', { name: 'Quanti allenamenti chiedi' }).click()
  await page.getByRole('option', { name: '4 a settimana' }).click()
  await expect.poll(async () => (await (await api.get(`/api/v1/clients/${id}`)).json()).weeklyWorkouts).toBe(4)
  await page.getByRole('link', { name: 'Imposta: Calorie in linea' }).click()
  await expect(page).toHaveURL(/vista=calorie/)
})
