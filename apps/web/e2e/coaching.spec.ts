import { randomUUID } from 'node:crypto'
import { expect, test } from '@playwright/test'
import type { APIRequestContext, Page } from '@playwright/test'

const ip = `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join('.')}`
test.use({ extraHTTPHeaders: async ({ baseURL }, use) => use({ 'x-forwarded-for': `${ip.split('.').slice(0, 3).join('.')}.${Math.floor(Math.random() * 250)}`, 'origin': baseURL! }) })
const post = async (request: APIRequestContext, path: string, data: unknown = {}) => {
  const response = await request.post(path, { data })
  expect(response.status(), path).toBe(200)
  return response.json()
}
async function begin(page: Page, names: string[]) {
  await post(page.request, '/api/auth/sign-up/email', { name: 'Marta', email: `${randomUUID()}@example.test`, password: 'una-password-lunga' })
  await post(page.request, '/api/v1/setup', { name: 'Marta' })
  const clients: Record<string, string> = {}
  for (const name of names) clients[name] = (await post(page.request, '/api/v1/clients', { name, goal: '' })).id
  const templates = await (await page.request.get('/api/v1/programs')).json()
  return { clients, template: templates.find((t: any) => t.name.startsWith('Tre')).id as string, read: async (path: string) => (await page.request.get(path)).json() }
}

test('limiti e attrezzi: l\'editor avvisa mentre si scrive', async ({ page }) => {
  const { clients, template, read } = await begin(page, ['Giulia Ferri'])
  const id = clients['Giulia Ferri']!
  await page.goto(`/clienti/${id}?vista=partenza`)
  await page.getByRole('group', { name: 'Limiti da rispettare' }).getByRole('button', { name: 'Ginocchio' }).click()
  await page.getByRole('group', { name: 'Attrezzatura disponibile' }).getByRole('button', { name: 'manubri' }).click()
  await page.getByRole('textbox', { name: 'Infortuni e limiti' }).fill('Menisco')
  await expect.poll(async () => { const c = await read(`/api/v1/clients/${id}`); return [c.limits?.areas.map((a: any) => a.area), c.person?.equipment, c.person?.injuries] }).toEqual([['knee'], ['manubri'], 'Menisco'])
  const { id: program } = await post(page.request, '/api/v1/programs', { name: 'Prova', clientId: id, copyOf: template })
  await page.goto(`/schede/${program}`)
  await expect(page.getByText('Attenzione: ginocchio').first()).toBeVisible()
  await expect(page.getByText(/^Non ha: /).first()).toBeVisible()

  // Tecnica avanzata e settimana di scarico.
  await page.locator('[data-col="sets"]').first().click()
  await page.getByRole('combobox', { name: 'Tecnica' }).click()
  await page.getByRole('option', { name: 'Drop set' }).click()
  await expect(page.locator('[data-col="exercise"]').first()).toContainText('Ultima serie: drop set, 2 volte, -20%')
  await page.getByRole('button', { name: 'Azioni sulla settimana' }).or(page.getByRole('button', { name: /settiman/i }).last()).first().click()
  await page.getByRole('menuitem', { name: 'Duplica la settimana 1 come scarico' }).click()
  await expect.poll(async () => (await read(`/api/v1/programs/${program}`)).draft.days.filter((d: any) => d.week === 2).length).toBe(3)
  const { draft } = await read(`/api/v1/programs/${program}`)
  const first = (week: number) => draft.days.find((d: any) => d.week === week).blocks[0].slots[0]
  expect(first(1).technique).toMatchObject({ kind: 'drop', rounds: 2 })
  expect(first(2).technique).toBeUndefined()
  expect(first(2).sets).toBeLessThan(first(1).sets)
})

test('fasi e pliche dalla pagina del cliente', async ({ page }) => {
  const { clients, read } = await begin(page, ['Giulia Ferri'])
  const id = clients['Giulia Ferri']!
  await page.goto(`/clienti/${id}?vista=schede`)
  await page.getByRole('button', { name: 'Parti da 12 settimane' }).click()
  await page.getByRole('combobox', { name: 'Durata della fase 1' }).click()
  await page.getByRole('option', { name: '3 settimane', exact: true }).click()
  await page.getByRole('button', { name: 'Togli la fase 5' }).click()
  await expect.poll(async () => (await read(`/api/v1/clients/${id}`)).phases?.phases.map((p: any) => `${p.kind} ${p.weeks}`)).toEqual(['volume 3', 'deload 1', 'intensity 4', 'deload 1'])
  await page.goto(`/clienti/${id}?vista=progressi`)
  await page.getByRole('button', { name: 'Aggiungi misura' }).click()
  await page.getByLabel('Petto').fill('9,3')
  await page.getByRole('button', { name: 'Salva', exact: true }).click()
  await expect(page.getByText(/Petto: scrivi un valore/)).toBeVisible()
  await page.getByLabel('Petto').fill('9,5')
  await page.getByLabel('Coscia').fill('18')
  await page.getByRole('button', { name: 'Salva', exact: true }).click()
  await expect(page.getByText('27,5 mm')).toBeVisible()
})

test('un modello applicato a più clienti', async ({ page }) => {
  const { clients, template, read } = await begin(page, ['Anna', 'Luca', 'Zeno'])
  await post(page.request, '/api/v1/programs', { name: 'Tre giorni', clientId: clients.Anna, copyOf: template })
  await page.goto('/schede')
  await page.getByRole('button', { name: /^Applica Tre giorni.* a più clienti/ }).click()
  await expect(page.getByRole('checkbox', { name: 'Anna' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Luca' })).not.toBeChecked()
  await page.getByRole('checkbox', { name: 'Luca' }).click()
  await page.getByRole('button', { name: 'Applica a 2 clienti' }).click()
  await expect(page.getByText('Schede pubblicate per 2 clienti').first()).toBeVisible()
  for (const [name, n] of [['Anna', 1], ['Luca', 1], ['Zeno', 0]] as const) expect((await read(`/api/v1/clients/${clients[name]}`)).programs.filter((p: any) => p.publishedRev !== null), name).toHaveLength(n)
})
