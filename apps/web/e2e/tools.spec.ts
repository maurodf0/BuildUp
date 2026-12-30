import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { expect, test as base } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'

const ip = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`
const post = async (request: APIRequestContext, path: string, data: unknown = {}) => {
  const response = await request.post(path, { data })
  expect(response.status(), path).toBe(200)
  return response.json()
}
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/g-${name}.png` }) }
const test = base.extend<{ api: APIRequestContext }>({
  extraHTTPHeaders: async ({ baseURL }, use) => use({ 'x-forwarded-for': ip(), 'origin': baseURL! }),
  api: async ({ page }, use) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await post(page.request, '/api/auth/sign-up/email', { name: 'Marta', email: `${randomUUID()}@example.test`, password: 'una-password-lunga' })
    await post(page.request, '/api/v1/setup', { name: 'Marta' })
    await use(page.request)
    expect(errors).toEqual([])
  },
})

test('primi passi: si spuntano da soli fino alla scheda pubblicata, poi spariscono', async ({ page, api }) => {
  await page.goto('/')
  await expect(page.getByText('0 di 4')).toBeVisible()
  await shot(page, 'passi')
  await page.getByRole('main').getByRole('link', { name: 'Aggiungi', exact: true }).click()
  await page.getByLabel('Nome', { exact: true }).fill('Davide Sala')
  await page.getByRole('button', { name: 'Aggiungi', exact: true }).click()
  await expect(page).toHaveURL(/clienti\/[0-9a-f-]{36}/)
  // Aggiungere un cliente prepara subito il suo invito: il passo è fatto quando il codice c'è davvero.
  await expect(page.getByRole('dialog').getByRole('img', { name: /QR/ })).toBeVisible()
  const [person] = await (await api.get('/api/v1/clients')).json()
  await page.goto('/')
  await expect(page.getByText('2 di 4')).toBeVisible()
  await page.getByRole('main').getByRole('link', { name: 'Prepara' }).click()
  await expect(page).toHaveURL(/vista=schede/)
  const template = (await (await api.get('/api/v1/programs')).json())[0]
  const { id } = await post(api, '/api/v1/programs', { name: 'Forza', clientId: person.id, copyOf: template.id })
  await post(api, `/api/v1/programs/${id}/publish`)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Oggi|cos|allenat/i }).first()).toBeVisible()
  await expect(page.getByRole('heading', { name: 'I primi passi' })).toHaveCount(0)
})

test('importa i clienti da Excel e da un incolla, senza doppioni', async ({ page, api }) => {
  await post(api, '/api/v1/clients', { name: 'Giulia Ferri' })
  await page.goto('/clienti')
  await page.getByRole('link', { name: 'Importa' }).click()
  await page.locator('input[type=file]').setInputFiles(fileURLToPath(new URL('clienti.xlsx', import.meta.url)))
  await expect(page.getByRole('heading', { name: '2 clienti da aggiungere' })).toBeVisible()
  await expect(page.getByText('3331234567 · Forza · fino al')).toBeVisible()
  await expect(page.getByText('C\'è già: non lo aggiungiamo di nuovo.')).toBeVisible()
  await expect(page.getByText('Colonne che non usiamo: Saldo.')).toBeVisible()
  await shot(page, 'importa')
  await page.getByRole('button', { name: 'Aggiungi 2 clienti' }).click()
  await expect(page.getByRole('link', { name: 'Sara Prova' })).toBeVisible()
  const list = await (await api.get('/api/v1/clients')).json()
  expect(list.map((c: any) => [c.name, c.renewsOn])).toEqual([['Giulia Ferri', null], ['Ivo Esempio', null], ['Sara Prova', '2027-03-31']])

  await page.goto('/clienti/importa')
  await page.getByLabel('Oppure incolla le righe copiate').fill('Nome\tTelefono\nSara Prova\t\nLeo Nuovo\t333 111 2222')
  await page.getByRole('button', { name: 'Aggiungi 1 cliente' }).click()
  await expect(page.getByRole('link', { name: 'Leo Nuovo' })).toBeVisible()
})

test('un blocco salvato da una scheda si inserisce in un\'altra con un tocco', async ({ page, api }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const { id: clientId } = await post(api, '/api/v1/clients', { name: 'Giulia Ferri' })
  const template = (await (await api.get('/api/v1/programs')).json()).find((p: any) => p.name.startsWith('Tre'))
  const { id } = await post(api, '/api/v1/programs', { name: 'Prima', clientId, copyOf: template.id })
  await page.goto(`/schede/${id}`)
  await page.locator('[data-col="handle"]').nth(0).click()
  await page.locator('[data-col="handle"]').nth(1).click()
  await page.getByRole('button', { name: 'Salva come blocco' }).click()
  await page.getByLabel('Nome del blocco').fill('Inizio gambe')
  await page.getByRole('button', { name: 'Salva', exact: true }).click()
  await page.getByRole('button', { name: 'Blocchi' }).click()
  await expect(page.getByRole('button', { name: /^Inizio gambe/ })).toBeVisible()
  await shot(page, 'blocchi')
  const { id: second } = await post(api, '/api/v1/programs', { name: 'Seconda', clientId })
  await page.goto(`/schede/${second}`)
  await page.getByRole('button', { name: 'Blocchi' }).click()
  await page.getByRole('button', { name: /^Inizio gambe/ }).click()
  await expect(page.locator('[data-col="exercise"]')).toHaveCount(2)
})
