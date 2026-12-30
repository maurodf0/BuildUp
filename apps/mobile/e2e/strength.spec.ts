import { expect } from '@playwright/test'
import type { BrowserContext, Page, Route } from '@playwright/test'
import { API, join, phone, test } from './setup.ts'
import type { Coach } from './setup.ts'

const BENCH = 'base-panca-piana-con-bilanciere', SQUAT = 'base-squat-con-bilanciere', PLANK = 'base-plank', PUSH = 'base-piegamenti-a-terra'
const slot = (id: string, exerciseId: string, over = {}) => ({ id, exerciseId, sets: 3, target: { min: 5, max: 5 }, alternatives: [], ...over })
const shot = async (page: Page, name: string) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/f-${name}.png` }) }
async function publish(coach: Coach, blocks: unknown[], after: unknown[] = []) {
  const { draftRev } = await (await coach.api.get(`/api/v1/programs/${coach.programId}`)).json()
  const day = (id: string, name: string, list: unknown[]) => ({ id, name, week: 1, estimatedMinutes: 1, blocks: list })
  const draft = { name: 'Forza', days: [day('d1', 'Primo', blocks), ...after.length ? [day('d2', 'Secondo', after)] : []] }
  expect((await coach.api.put(`/api/v1/programs/${coach.programId}/draft`, { data: { baseRev: draftRev, draft, endsOn: null } })).status()).toBe(200)
  await coach.post(`/api/v1/programs/${coach.programId}/publish`)
}
const maxes = (coach: Coach, weightKg: string) => coach.post(`/api/v1/clients/${coach.clientId}/maxes`, { maxes: [{ exerciseId: BENCH, weightKg, measuredOn: '2026-12-01' }] })
const open = async (browser: Parameters<typeof phone>[0], coach: Coach) => {
  const one = await phone(browser)
  if (process.env.DARK) await one.page.emulateMedia({ colorScheme: 'dark' })
  await one.page.clock.install()
  await join(one.page, coach.code, undefined, 'Primo')
  return one
}
/** Nel browser anche i file dell'app passano dalla rete: qui manca solo il server, come su un telefono con l'app installata. */
const offline = (context: BrowserContext) => context.route(`${API}/**`, cut)
const online = (context: BrowserContext) => context.unroute(`${API}/**`, cut)
const cut = (route: Route) => route.abort()
const clock = (page: Page) => page.getByTestId('circuit-clock')

test('percentuale e test: chili pronti anche senza rete, il risultato aspetta il coach', async ({ coach, browser }) => {
  await maxes(coach, '100')
  await publish(coach, [{ id: 'b1', restSeconds: 120, slots: [slot('t', BENCH, { test: 3, target: { min: 3, max: 3 } })] }, { id: 'b2', restSeconds: 90, slots: [slot('p', BENCH, { percent: 80 })] }])
  const { page, context } = await open(browser, coach)
  await offline(context)
  await page.getByRole('button', { name: 'Inizia allenamento' }).click()
  // Tre ripetizioni al 92% di ciò che si dovrebbe sollevare con un massimale di 100 kg.
  await expect(page.getByLabel('Peso in kg')).toHaveValue('82,5')
  await page.getByTestId('register').click()
  await expect(page.getByLabel('Peso in kg')).toHaveValue('85')
  await page.getByRole('button', { name: '3 di riserva' }).click()
  // Con tre ripetizioni di margine si sale di più.
  await expect(page.getByLabel('Peso in kg')).toHaveValue('90')
  await shot(page, 'test')
  await page.getByTestId('register').click()
  await page.getByRole('button', { name: 'Nessuna di riserva' }).click()
  await expect(page.getByText('Sei arrivato al limite')).toBeVisible()
  await page.getByRole('button', { name: 'Chiudi il test' }).click()

  await expect(page.getByText('80% del massimale')).toBeVisible()
  await expect(page.getByLabel('Peso in kg')).toHaveValue('80')
  await page.reload()
  await expect(page.getByLabel('Peso in kg')).toHaveValue('80')
  await page.getByTestId('register').click()
  await page.getByRole('button', { name: /apri l'elenco/ }).click()
  await page.getByRole('button', { name: 'Concludi allenamento' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Concludi allenamento' }).click()
  await expect(page.getByRole('heading', { name: 'Risultato del test' })).toBeVisible()
  await expect(page.getByText('99 kg')).toBeVisible()
  await shot(page, 'test-fine')
  await online(context)
  await expect.poll(async () => { await page.clock.runFor(3000); return (await coach.detail()).tests.map((t: any) => [t.from, t.to]) }, { timeout: 20_000 }).toEqual([['100', '99']])
  await context.close()
})

test('intervalli: il tempo va avanti ad app chiusa, e le serie arrivano una volta sola', async ({ coach, browser }) => {
  await publish(coach, [
    { id: 'c1', restSeconds: 0, timer: { kind: 'interval', work: 40, rest: 20 }, slots: [slot('x', PLANK, { sets: 3, target: { min: 40, max: 40 } }), slot('y', PUSH, { sets: 3, target: { min: 10, max: 10 } })] },
    { id: 'b2', restSeconds: 90, slots: [slot('z', SQUAT)] },
  ])
  const { page, context } = await open(browser, coach)
  await shot(page, 'oggi-tempo')
  await offline(context)
  await page.getByRole('button', { name: 'Inizia allenamento' }).click()
  await expect(page.getByRole('heading', { name: 'Intervalli' })).toBeVisible()
  await shot(page, 'tempo')
  await page.getByRole('button', { name: 'Inizia', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Preparati' })).toBeVisible()
  await page.clock.fastForward(15_000)
  await expect(page.getByRole('heading', { name: 'Plank' })).toBeVisible()
  await shot(page, 'tempo-lavoro')
  await page.clock.fastForward(40_000)
  await expect(page.getByRole('heading', { name: 'Pausa' })).toBeVisible()
  await shot(page, 'tempo-pausa')

  // Metà blocco con la pagina ricaricata: si riprende dal secondo giusto.
  await page.reload()
  await page.clock.fastForward(75_000)
  await expect(page.getByText('Giro 2 di 3')).toBeVisible()
  await page.getByRole('button', { name: 'Metti in pausa' }).click()
  await expect(page.getByRole('heading', { name: 'In pausa' })).toBeVisible()
  const left = await clock(page).textContent()
  await page.clock.fastForward(60_000)
  await expect(clock(page)).toHaveText(left!)
  await page.getByRole('button', { name: 'Riprendi', exact: true }).click()
  await page.clock.fastForward(300_000)
  await expect(page.getByRole('heading', { name: 'Tempo finito' })).toBeVisible()
  await shot(page, 'tempo-fine')
  await page.getByRole('button', { name: 'Registra 6 serie' }).dblclick()
  await expect(page.getByRole('heading', { name: /Squat/ })).toBeVisible()

  await online(context)
  await expect.poll(async () => { await page.clock.runFor(3000); return (await coach.detail()).sessions[0]?.sets.length }, { timeout: 20_000 }).toBe(6)
  const [{ sets }] = (await coach.detail()).sessions
  expect(sets.map((s: any) => `${s.slotId}${s.setIndex} ${s.amount}`).sort()).toEqual(['x0 40', 'x1 40', 'x2 40', 'y0 10', 'y1 10', 'y2 10'])
  await context.close()
})

test('amrap: ogni giro si salva subito; fermandosi prima restano solo i giri finiti', async ({ coach, browser }) => {
  await publish(coach, [{ id: 'c1', restSeconds: 0, timer: { kind: 'amrap', seconds: 300 }, slots: [slot('x', PUSH, { sets: 1, target: { min: 10, max: 10 } }), slot('y', SQUAT, { sets: 1, target: { min: 8, max: 8 }, load: '40' })] }, { id: 'e1', restSeconds: 0, timer: { kind: 'emom', every: 60 }, slots: [slot('z', PUSH, { sets: 5 })] }])
  const { page, context } = await open(browser, coach)
  await page.getByRole('button', { name: 'Inizia allenamento' }).click()
  await page.getByRole('button', { name: /Più carico, Squat/ }).click()
  await expect(page.getByText('42,5 kg')).toBeVisible()
  await page.getByRole('button', { name: 'Inizia', exact: true }).click()
  await page.clock.fastForward(12_000)
  await page.getByRole('button', { name: 'Giro 1 finito' }).click()
  await page.getByRole('button', { name: 'Giro 2 finito' }).click()
  await expect(page.getByText('2 giri')).toBeVisible()
  await shot(page, 'amrap')
  await page.reload()
  await expect(page.getByText('2 giri')).toBeVisible()
  // Finire l'allenamento con un blocco aperto riporta lì: nulla sparisce in silenzio.
  await page.getByRole('button', { name: /apri l'elenco/ }).click()
  await page.getByRole('button', { name: 'Concludi allenamento' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Concludi allenamento' }).click()
  await expect(page.getByText('Registra o scarta questo blocco prima di finire.')).toBeVisible()
  await page.getByRole('button', { name: 'Metti in pausa' }).click()
  await page.getByRole('button', { name: 'Chiudi con 2 giri' }).click()

  await expect(page.getByRole('heading', { name: 'EMOM' })).toBeVisible()
  await page.getByRole('button', { name: 'Inizia', exact: true }).click()
  await page.clock.fastForward(135_000)
  await page.getByRole('button', { name: 'Metti in pausa' }).click()
  await page.getByRole('button', { name: 'Registra 2 serie' }).click()
  await page.getByRole('button', { name: 'Concludi allenamento' }).click()
  await expect(page.getByRole('link', { name: 'Torna a oggi' }).last()).toBeVisible()
  await expect.poll(async () => { await page.clock.runFor(3000); return (await coach.detail()).sessions[0]?.status }, { timeout: 20_000 }).toBe('completed')
  const [{ sets, snapshot }] = (await coach.detail()).sessions
  expect(sets.map((s: any) => `${s.slotId}${s.setIndex} ${s.weightKg} ${s.amount}`).sort()).toEqual(['x0 null 10', 'x1 null 10', 'y0 42.5 8', 'y1 42.5 8', 'z0 null 5', 'z1 null 5'])
  const slots = snapshot.day.blocks.flatMap((b: any) => b.slots)
  expect(slots.map((s: any) => [s.sets, s.planned])).toEqual([[2, undefined], [2, undefined], [2, 5]])
  await context.close()
})
