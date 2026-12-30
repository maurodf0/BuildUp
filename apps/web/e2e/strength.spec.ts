import { randomUUID } from 'node:crypto'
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

const BENCH = 'base-panca-piana-con-bilanciere', SQUAT = 'base-squat-con-bilanciere', PLANK = 'base-plank'
const slot = (id: string, exerciseId: string, over = {}) => ({ id, exerciseId, sets: 4, target: { min: 5, max: 5 }, alternatives: [], ...over })
async function program(api: APIRequestContext, slots: ReturnType<typeof slot>[][]) {
  const { id: clientId } = await post(api, '/api/v1/clients', { name: 'Giulia Ferri' })
  const { id } = await post(api, '/api/v1/programs', { name: 'Forza', clientId })
  const days = slots.map((list, i) => ({ id: `d${i}`, name: `Giorno ${'AB'[i]}`, week: 1, estimatedMinutes: 1, blocks: list.map(s => ({ id: `b${s.id}`, restSeconds: 120, slots: [s] })) }))
  expect((await api.put(`/api/v1/programs/${id}/draft`, { data: { baseRev: 1, draft: { name: 'Forza', days }, endsOn: null } })).status()).toBe(200)
  return { id, clientId }
}
const draftOf = async (api: APIRequestContext, id: string) => (await (await api.get(`/api/v1/programs/${id}`)).json()).draft

test('percentuale: si scrive nella cella, chiede il massimale che manca e mostra i chili', async ({ page, api }) => {
  const { id, clientId } = await program(api, [[slot('a', BENCH), slot('b', SQUAT)]])
  await page.goto(`/schede/${id}`)
  const load = (row: string) => page.locator(`[data-row="${row}"][data-col="load"]`)
  await load('a').fill('80%')
  await load('a').press('Enter')
  await load('b').fill('72,5 %')
  await load('b').press('Enter')
  await expect(page.getByText('Manca il massimale')).toHaveCount(2)
  await page.getByRole('button', { name: 'Scrivi 2 massimali' }).click()
  const dialog = page.getByRole('dialog', { name: 'Massimali di Giulia Ferri' })
  await dialog.getByLabel('Massimale di Panca piana con bilanciere').fill('102,5')
  await dialog.getByLabel('Massimale di Squat con bilanciere').fill('140')
  await shot(page, 'massimali')
  await dialog.getByRole('button', { name: 'Salva i massimali' }).click()
  // 102,5 × 80% = 82, che sul bilanciere diventa 82,5.
  await expect(page.getByText('82,5 kg', { exact: true })).toBeVisible()
  await expect(page.getByText('102,5 kg', { exact: true })).toBeVisible()
  await expect(load('a')).toHaveValue('80%')
  await shot(page, 'percentuali')
  await page.getByRole('button', { name: 'Pubblica' }).click()
  await expect(page.getByRole('button', { name: 'Pubblicata' })).toBeVisible()
  const { maxes } = await (await api.get(`/api/v1/clients/${clientId}`)).json()
  expect(maxes.map((m: any) => [m.exerciseId, m.weightKg])).toEqual([[BENCH, '102.5'], [SQUAT, '140']])

  await page.goto(`/clienti/${clientId}?vista=progressi`)
  await expect(page.getByText('102,5 kg')).toBeVisible()
  await shot(page, 'massimali-cliente')
})

test('un ciclo di quattro settimane nasce da una sola, e si annulla con un passo', async ({ page, api }) => {
  const { id } = await program(api, [[slot('a', BENCH), slot('b', PLANK)], [slot('c', SQUAT)]])
  await page.goto(`/schede/${id}`)
  await page.getByRole('button', { name: 'Azioni sulla settimana' }).click()
  await page.getByRole('menuitem', { name: 'Programma un ciclo dalla settimana 1' }).click()
  const dialog = page.getByRole('dialog', { name: 'Programma le settimane' })
  await expect(dialog.getByRole('checkbox', { checked: true })).toHaveCount(2)
  await dialog.getByLabel('Percentuale, settimana 3').fill('82.5')
  await shot(page, 'ciclo')
  await dialog.getByRole('button', { name: 'Crea 4 settimane' }).click()
  await page.getByRole('button', { name: 'Settimana 3' }).click()
  await expect(page.locator('[data-col="load"]').first()).toHaveValue('82,5%')
  await expect.poll(async () => (await draftOf(api, id)).days.length).toBe(8)
  const { days } = await draftOf(api, id)
  const row = (week: number, exerciseId: string) => days.filter((d: any) => d.week === week).flatMap((d: any) => d.blocks).flatMap((b: any) => b.slots).find((s: any) => s.exerciseId === exerciseId)
  expect([1, 2, 3, 4].map(w => [row(w, BENCH).percent, row(w, BENCH).sets, row(w, BENCH).target.max])).toEqual([[70, 4, 8], [75, 4, 6], [82.5, 4, 5], [60, 3, 5]])
  expect(row(3, SQUAT).percent).toBe(82.5)
  expect(row(3, PLANK).percent).toBeUndefined()
  await page.getByRole('button', { name: 'Annulla', exact: true }).click()
  await expect.poll(async () => (await draftOf(api, id)).days.length).toBe(2)
})

test('blocco a tempo, test e obiettivi per muscolo si salvano dalla scheda', async ({ page, api }) => {
  const { id } = await program(api, [[slot('a', BENCH), slot('b', PLANK, { target: { min: 30, max: 30 } }), slot('c', SQUAT)]])
  await page.goto(`/schede/${id}`)
  const side = page.getByRole('complementary', { name: /Dettagli/ })
  await page.locator('[data-row="b"][data-col="sets"]').click()
  await side.getByRole('combobox', { name: 'Blocco a tempo' }).click()
  await page.getByRole('option', { name: 'Intervalli' }).click()
  await side.getByLabel('Lavoro').fill('45')
  await side.getByLabel('Lavoro').press('Tab')
  await side.getByLabel('Giri').fill('6')
  await side.getByLabel('Giri').press('Tab')
  await expect(page.getByText('Intervalli, 6 giri: 0:45 di lavoro, 0:20 di pausa')).toBeVisible()
  await page.locator('[data-row="c"][data-col="sets"]').click()
  await side.getByRole('combobox', { name: 'Test del massimale' }).click()
  await page.getByRole('option', { name: 'Test su 3 ripetizioni' }).click()
  await expect(page.locator('[data-row="c"][data-col="load"]')).toHaveValue('Test')
  await side.getByRole('button', { name: 'Imposta obiettivi' }).click()
  await side.getByLabel('petto', { exact: true }).fill('8-12')
  await side.getByLabel('petto', { exact: true }).press('Tab')
  await side.getByRole('button', { name: 'Fatto' }).click()
  await expect(side.getByText('su 8-12')).toBeVisible()
  await expect(side.getByText('sotto')).toBeVisible()
  await shot(page, 'blocchi')
  await expect.poll(async () => (await draftOf(api, id)).volume).toEqual({ petto: { min: 8, max: 12 } })
  const { days: [day] } = await draftOf(api, id)
  expect(day.blocks[1]).toMatchObject({ timer: { kind: 'interval', work: 45, rest: 20 }, slots: [{ sets: 6, target: { min: 45, max: 45 } }] })
  expect(day.blocks[2].slots[0]).toMatchObject({ test: 3, sets: 3, target: { min: 3, max: 3 } })
  // Un carico scritto nella cella chiude il test.
  await page.locator('[data-row="c"][data-col="load"]').fill('100')
  await page.locator('[data-row="c"][data-col="load"]').press('Enter')
  await expect.poll(async () => (await draftOf(api, id)).days[0].blocks[2].slots[0].test).toBeUndefined()
})
