import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { API, PASSWORD, join, phone, test as base } from './setup.ts'

// Il driver è quello del server: l'app non parla mai con il database.
const pg = createRequire(new URL('../../web/package.json', import.meta.url))('pg')

const shot = async (page: Page, name: string) => {
  // Anche sul telefono più stretto nulla deve uscire di lato.
  await page.setViewportSize({ width: 320, height: 700 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth), name).toBeLessThanOrEqual(320)
  // Un'icona non compresa nell'app non dà errori: lascia solo un buco.
  await expect.poll(() => page.locator('.iconify').evaluateAll(all => all.filter(x => getComputedStyle(x).maskImage === 'none' && getComputedStyle(x).backgroundImage === 'none').map(x => x.className)), name).toEqual([])
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/f-${name}-320.png` })
  await page.setViewportSize({ width: 390, height: 844 })
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/f-${name}.png`, fullPage: true })
}
/** Il coach di prova con un'email nota, per accedere dal telefono. */
const test = base.extend<{ trainer: Page, trainee: Page }>({
  trainer: async ({ browser, coach }, use) => {
    const { context, page } = await phone(browser)
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    if (process.env.DARK) await page.emulateMedia({ colorScheme: 'dark' })
    const { user } = await (await coach.api.get('/api/v1/me')).json()
    await page.goto('/')
    await page.getByRole('button', { name: 'Ho già un account' }).click()
    await page.getByLabel('Indirizzo del server').fill(API)
    await page.getByLabel('Email').fill(user.email)
    await page.getByLabel('Password').fill(PASSWORD)
    await page.getByRole('button', { name: 'Accedi' }).click()
    await expect(page.getByRole('heading', { name: 'Oggi', exact: true })).toBeVisible()
    await use(page)
    expect(errors).toEqual([])
    await context.close()
  },
  trainee: async ({ browser, coach }, use) => {
    const { context, page } = await phone(browser)
    await join(page, coach.code)
    await use(page)
    await context.close()
  },
})
const nav = (page: Page, name: string) => page.getByRole('navigation', { name: 'Navigazione principale' }).getByRole('link', { name })

test('un coach entra nell\'app, risponde a un check e resta fuori dalle schermate del cliente', async ({ coach, trainee, trainer }) => {
  await trainee.close()
  const template = await coach.post('/api/v1/check-templates', { name: 'Settimana', questions: [{ id: 'q', label: 'Come va?', kind: 'text', required: true }, { id: 's', label: 'Sonno', kind: 'scale', required: true }] })
  const { id: checkId } = await coach.post(`/api/v1/clients/${coach.clientId}/checks`, { templateId: template.id, dueOn: '2026-12-01', everyDays: null })
  expect(checkId).toBeTruthy()
  // La risposta del cliente, scritta direttamente: qui si prova il lato del coach.
  const db = new pg.Client(process.env.E2E_DATABASE_URL ?? 'postgres://buildup:buildup@localhost:5499/buildup_e2e')
  await db.connect()
  await db.query('update "check" set answers = $1, submitted_at = now() where id = $2', [{ q: { kind: 'text', value: 'Molto bene' }, s: { kind: 'scale', value: 8 } }, checkId])
  await db.query('insert into pain_report (id, organization_id, client_id, exercise_name, area, level, note, at) select $1, organization_id, id, $2, $3, 2, $4, now() from client where id = $5', [randomUUID(), 'Squat con bilanciere', 'knee', 'Solo in discesa', coach.clientId])
  await db.end()

  await nav(trainer, 'Clienti').click()
  await nav(trainer, 'Oggi').click()
  await expect(trainer.getByText('Ginocchio: Squat con bilanciere, oggi')).toBeVisible()
  await shot(trainer, 'coach-oggi')
  await trainer.getByRole('link', { name: 'Settimana, inviato oggi' }).click()
  await expect(trainer.getByText('Molto bene')).toBeVisible()
  await expect(trainer.getByText('8/10')).toBeVisible()
  await trainer.getByLabel('La tua risposta').fill('Ottimo, continua così')
  await shot(trainer, 'coach-check')
  await trainer.getByRole('button', { name: 'Invia la risposta' }).click()
  await expect(trainer.getByText('Ottimo, continua così')).toBeVisible()
  expect((await coach.detail()).checks[0].reply).toBe('Ottimo, continua così')

  await trainer.getByRole('link', { name: 'Indietro' }).click()
  await expect(trainer.getByRole('heading', { name: 'Giulia' })).toBeVisible()
  await expect(trainer.getByRole('heading', { name: 'Fastidi segnalati' })).toBeVisible()
  await shot(trainer, 'coach-cliente')
  await trainer.getByRole('button', { name: 'Segna come visto: Ginocchio' }).click()
  await expect(trainer.getByRole('heading', { name: 'Fastidi segnalati' })).toHaveCount(0)

  await trainer.goto('/progressi')
  await expect(trainer).toHaveURL('/coach')
  await trainer.reload()
  await expect(trainer.getByRole('heading', { name: 'Oggi', exact: true })).toBeVisible()
  // Sul telefono non resta nulla dei clienti.
  await nav(trainer, 'Profilo').click()
  await expect(trainer.getByText('Marta Conti')).toBeVisible()
  await shot(trainer, 'coach-profilo')
  await trainer.getByRole('button', { name: 'Elimina account' }).click()
  await trainer.getByLabel('Conferma con la password').fill(PASSWORD)
  await trainer.getByRole('button', { name: 'Elimina per sempre' }).click()
  await expect(trainer.getByRole('button', { name: 'Ho un codice' })).toBeVisible()
  expect((await coach.api.get('/api/v1/me')).status()).toBe(401)
})

test('piccola modifica alla scheda: si salva da sola, si pubblica, e il cliente la riceve', async ({ trainee, trainer }) => {
  await nav(trainer, 'Clienti').click()
  await trainer.getByRole('link', { name: 'Giulia' }).click()
  await trainer.getByRole('link', { name: 'Forza' }).click()
  await expect(trainer.getByText('Giulia vede questa versione.')).toBeVisible()
  const day = trainer.getByRole('region', { name: 'Corpo intero A' })
  await day.getByRole('button', { name: /Squat con bilanciere/ }).click()
  await trainer.getByRole('textbox', { name: 'Serie' }).fill('5')
  await trainer.getByLabel('Nota per il cliente').fill('Scendi piano')
  await shot(trainer, 'coach-esercizio')
  await trainer.getByRole('button', { name: 'Fatto' }).click()
  await day.getByRole('button', { name: /Panca piana con bilanciere/ }).click()
  await trainer.getByRole('button', { name: 'Sostituisci l\'esercizio' }).click()
  await trainer.getByRole('searchbox').fill('panca manubri')
  await trainer.getByRole('dialog').getByRole('listitem').getByRole('button').first().click()
  await trainer.getByRole('dialog').getByRole('button', { name: 'Sostituisci l\'esercizio' }).click()
  await expect(day.getByRole('button', { name: /Panca piana con bilanciere/ })).toHaveCount(0)
  await expect(trainer.getByText('Bozza salvata')).toBeVisible()
  await expect(trainer.getByText('Giulia vede ancora la versione precedente.')).toBeVisible()
  await shot(trainer, 'coach-scheda')
  await trainer.getByRole('button', { name: 'Pubblica per Giulia' }).click()
  await expect(trainer.getByRole('button', { name: 'Pubblicata' })).toBeVisible()
  await trainee.reload()
  await expect(trainee.getByText('5 × ').first()).toBeVisible()
  await expect(trainee.getByText('Panca piana con bilanciere')).toHaveCount(0)
})

test('senza rete e con una modifica altrui non si perde e non si sovrascrive nulla', async ({ coach, trainer }) => {
  await trainer.goto(`/coach/schede/${coach.programId}`)
  const day = trainer.getByRole('region', { name: 'Corpo intero A' })
  const sets = async (n: string) => {
    await day.getByRole('button', { name: /Squat con bilanciere/ }).click()
    await trainer.getByRole('textbox', { name: 'Serie' }).fill(n)
    await trainer.getByRole('button', { name: 'Fatto' }).click()
  }
  const down = (route: any) => route.abort()
  await expect(day).toBeVisible()
  await trainer.route(`${API}/**`, down)
  await sets('6')
  await expect(trainer.getByText('Non salvata')).toBeVisible()
  await trainer.getByRole('link', { name: 'Indietro' }).click()
  await trainer.getByRole('button', { name: 'Resta qui' }).click()
  await expect(day.getByText(/^6 × /)).toBeVisible()
  await trainer.unroute(`${API}/**`, down)
  await trainer.getByRole('button', { name: 'Riprova a salvare' }).click()
  await expect(trainer.getByText('Bozza salvata')).toBeVisible()

  const program = async () => (await coach.api.get(`/api/v1/programs/${coach.programId}`)).json()
  const now = await program()
  await coach.api.put(`/api/v1/programs/${coach.programId}/draft`, { data: { baseRev: now.draftRev, draft: { ...now.draft, name: 'Dal pannello' }, endsOn: null } })
  await sets('7')
  await expect(trainer.getByText('Questa scheda è stata modificata altrove.')).toBeVisible()
  expect((await program()).draft.name).toBe('Dal pannello')
  await trainer.getByRole('button', { name: 'Ricarica la scheda' }).click()
  await expect(day.getByText(/^6 × /)).toBeVisible()
})

test('gruppo: il cliente dice se ci sarà, il coach fa l\'appello dal telefono', async ({ coach, trainee, trainer }) => {
  const { id } = await coach.post('/api/v1/groups', { name: 'Preparazione estate' })
  await coach.api.put(`/api/v1/groups/${id}/members`, { data: { clientIds: [coach.clientId] } })
  await coach.post(`/api/v1/groups/${id}/events`, { title: 'Circuito', minutes: 60, place: 'Sala 2', dates: [Date.now() + 1_800_000, Date.now() + 7 * 86_400_000] })
  await trainee.reload()
  await trainee.getByRole('link', { name: /Circuito, ci sarai\?/ }).click()
  await trainee.getByRole('button', { name: 'Ci sono', exact: true }).first().click()
  await expect(trainee.getByRole('button', { name: 'Ci sono', exact: true }).first()).toHaveAttribute('aria-pressed', 'true')
  await shot(trainee, 'incontri')

  await nav(trainer, 'Clienti').click()
  await nav(trainer, 'Oggi').click()
  await trainer.getByRole('link', { name: /Preparazione estate/ }).click()
  await expect(trainer.getByText('Ha detto che ci sarà')).toBeVisible()
  await trainer.getByRole('group', { name: 'Presenza di Giulia' }).getByRole('button', { name: 'C\'era' }).click()
  await expect(trainer.getByText('1 su 1')).toBeVisible()
  await shot(trainer, 'coach-gruppo')
  await trainer.getByRole('button', { name: 'Incontro successivo' }).click()
  await expect(trainer.getByText('Non ha ancora risposto')).toBeVisible()
  await trainee.goto('/')
  await expect(trainee.getByRole('link', { name: /Circuito, ci sei/ })).toBeVisible()
})
