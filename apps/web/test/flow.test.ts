import { newId } from '@buildup/shared'
import type { SyncOperation } from '@buildup/shared'
import { sql } from 'drizzle-orm'
import Stripe from 'stripe'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDatabase } from '../server/db/client.ts'
import { BASE, content, createCoach, createTeam, Person, setOperation, startOperation, sync } from './helpers.ts'
import type { Team } from './helpers.ts'
import { TEST_URL, WEBHOOK_SECRET } from './server.ts'

const db = createDatabase(TEST_URL)
afterAll(() => db.pool.end())
let team: Team
beforeAll(async () => { team = await createTeam('Carla') })
const count = async (sessionId: string) => Number((await db.execute<{ n: string }>(sql`select count(*) as n from set_log where session_id = ${sessionId}`)).rows[0]!.n)

describe('sincronizzazione', () => {
  it('accettazione 2: 20 serie arrivano una sola volta, anche con invii ripetuti e contemporanei', async () => {
    const session = newId()
    const operations = [startOperation(team, session), ...Array.from({ length: 20 }, (_, i) => setOperation(session, i))]
    const replies = await Promise.all(Array.from({ length: 5 }, () => sync(team.trainee, operations)))
    await sync(team.trainee, operations)
    expect(await count(session)).toBe(20)
    for (const reply of replies) expect(reply.results.map((r: any) => r.outcome.status)).toEqual(Array(21).fill('applied'))
  })

  it('accettazione 5: 12.5 resta esattamente 12.5', async () => {
    const session = newId()
    await sync(team.trainee, [startOperation(team, session), setOperation(session, 0, { weightKg: '12.5' })])
    const { rows } = await db.execute<{ w: string }>(sql`select weight_kg::text as w from set_log where session_id = ${session}`)
    expect(rows[0]!.w).toBe('12.50')
    const detail = await team.coach.ok('GET', `/api/v1/clients/${team.clientId}`)
    expect(detail.sessions.find((s: any) => s.id === session).sets[0].weightKg).toBe('12.5')
  })

  it('due telefoni correggono la stessa serie: nessun valore va perso', async () => {
    const session = newId()
    const id = newId()
    await sync(team.trainee, [startOperation(team, session), setOperation(session, 0, { entityId: id, weightKg: '50' })])
    const first = await sync(team.trainee, [setOperation(session, 0, { entityId: id, baseRev: 1, weightKg: '52.5' })])
    const late = await sync(team.trainee, [setOperation(session, 0, { entityId: id, baseRev: 1, weightKg: '55' })])
    expect(first.results[0].outcome).toEqual({ status: 'applied', rev: 2 })
    expect(late.results[0].outcome).toEqual({ status: 'conflict', current: { weightKg: '52.5', amount: 8, rev: 2, deleted: false } })
    const { rows } = await db.execute<{ w: string, o: string }>(sql`select weight_kg::float8::text as w, outcome as o from set_log_revision where set_id = ${id} order by received_at`)
    expect(rows).toEqual([{ w: '50', o: 'applied' }, { w: '52.5', o: 'applied' }, { w: '55', o: 'conflict' }])
    // Il cliente sceglie il secondo valore: parte dalla revisione corrente e viene accettato.
    expect((await sync(team.trainee, [setOperation(session, 0, { entityId: id, baseRev: 2, weightKg: '55' })])).results[0].outcome).toEqual({ status: 'applied', rev: 3 })
  })

  it('accettazione 3: pubblicare una nuova versione non tocca sessione in corso e storico', async () => {
    const session = newId()
    await sync(team.trainee, [startOperation(team, session), setOperation(session, 0)])
    const before = (await team.trainee.ok('GET', '/api/v1/client/state')).sessions.find((s: any) => s.id === session)
    const program = await team.coach.ok('GET', `/api/v1/programs/${team.programId}`)
    const draft = content('Forza 2')
    draft.days[0]!.blocks[0]!.slots[0]!.sets = 9
    await team.coach.ok('PUT', `/api/v1/programs/${team.programId}/draft`, { baseRev: program.draftRev, draft, endsOn: null })
    await team.coach.ok('POST', `/api/v1/programs/${team.programId}/publish`)
    // La sessione iniziata con la versione precedente continua a ricevere serie.
    expect((await sync(team.trainee, [setOperation(session, 1)])).results[0].outcome.status).toBe('applied')
    const state = await team.trainee.ok('GET', '/api/v1/client/state')
    expect(state.program.content.days[0].blocks[0].slots[0].sets).toBe(9)
    expect(state.sessions.find((s: any) => s.id === session).snapshot).toEqual(before.snapshot)
  })

  it('nota e sostituzione si sommano, un\'operazione malformata non blocca le altre', async () => {
    const session = newId()
    const at = Date.now()
    const operations = [
      startOperation(team, session), { opId: 'rotta', kind: 'boh' } as unknown as SyncOperation,
      { kind: 'session.note', opId: newId(), entityId: session, createdAt: at, payload: { slotId: 'A1a', text: 'l\'ultima "dura"' } },
      { kind: 'session.substitute', opId: newId(), entityId: session, createdAt: at, payload: { slotId: 'A1a', exerciseId: 'base-chest-press' } },
      { kind: 'session.finish', opId: newId(), entityId: session, createdAt: at, payload: { endedAt: at, status: 'completed' } },
    ] as SyncOperation[]
    expect((await sync(team.trainee, operations)).results.map((r: any) => r.outcome.status)).toEqual(['applied', 'rejected', 'applied', 'applied', 'applied'])
    const detail = await team.coach.ok('GET', `/api/v1/clients/${team.clientId}`)
    expect(detail.sessions.find((s: any) => s.id === session)).toMatchObject({ status: 'completed', slots: { A1a: { note: 'l\'ultima "dura"', substituteId: 'base-chest-press' } } })
  })
})

describe('coach', () => {
  it('la bozza salvata altrove non viene sovrascritta', async () => {
    const { id } = await team.coach.ok('POST', '/api/v1/programs', { name: 'Bozza', clientId: null })
    expect(await team.coach.ok('PUT', `/api/v1/programs/${id}/draft`, { baseRev: 1, draft: content(), endsOn: null })).toEqual({ rev: 2 })
    expect((await team.coach.call('PUT', `/api/v1/programs/${id}/draft`, { baseRev: 1, draft: content('Altra'), endsOn: null })).status).toBe(409)
    expect((await team.coach.ok('GET', `/api/v1/programs/${id}`)).name).toBe('Forza')
  })

  it('un giorno vuoto si salva ma non si pubblica', async () => {
    const { id } = await team.coach.ok('POST', '/api/v1/programs', { name: 'Vuota', clientId: team.clientId })
    await team.coach.ok('PUT', `/api/v1/programs/${id}/draft`, { baseRev: 1, draft: { name: 'Vuota', days: [{ id: 'x', name: '', week: 1, estimatedMinutes: 1, blocks: [] }] }, endsOn: null })
    expect((await team.coach.call('POST', `/api/v1/programs/${id}/publish`)).status).toBe(422)
  })

  it('l\'elenco dei modelli dice quali esercizi contiene ogni giorno', async () => {
    const templates = await team.coach.ok('GET', '/api/v1/programs')
    const three = templates.find((p: any) => p.name.startsWith('Tre'))
    expect(three.outline).toHaveLength(3)
    expect(three.outline[0].exercises).toHaveLength(3)
    expect(three.outline[0].exercises[0]).toBe('Squat con bilanciere')
    expect(three.outline[0].more).toBe(3)
  })

  it('un invito vale una volta sola e scade', async () => {
    const other = await Person.create('Terzo')
    expect((await other.call('POST', '/api/v1/invites/accept', { code: team.code })).status).toBe(404)
    const { id } = await team.coach.ok('POST', '/api/v1/clients', { name: 'Nuovo' })
    const { code } = await team.coach.ok('POST', `/api/v1/clients/${id}/invite`)
    expect(await other.ok('POST', '/api/v1/invites/lookup', { code: `${code.slice(0, 5)}-${code.slice(5)}`.toLowerCase() })).toEqual({ coach: 'Studio Carla', client: 'Nuovo' })
    await db.execute(sql`update invite set expires_at = now() - interval '1 minute' where client_id = ${id}`)
    expect((await other.call('POST', '/api/v1/invites/accept', { code })).status).toBe(404)
  })

  it('oggi mostra chi si è allenato e i check da leggere', async () => {
    const t = await team.coach.ok('GET', '/api/v1/today')
    expect(t.trained.length).toBeGreaterThan(0)
    expect(t.trained[0]).toMatchObject({ name: 'Cliente di Carla', day: { name: 'Giorno A' } })
  })
})

describe('check, consenso e privacy', () => {
  it('senza consenso non si raccoglie nulla; poi risposta, peso, risposta del coach e check successivo', async () => {
    const template = await team.coach.ok('POST', '/api/v1/check-templates', { name: 'Settimanale', questions: [
      { id: 'sonno', label: 'Sonno', kind: 'scale', required: true }, { id: 'peso', label: 'Peso', kind: 'weight', required: true }] })
    const { id } = await team.coach.ok('POST', `/api/v1/clients/${team.clientId}/checks`, { templateId: template.id, dueOn: '2026-12-25', everyDays: 7 })
    const answers = { sonno: { kind: 'scale', value: 7 }, peso: { kind: 'weight', value: '71.4' } }
    expect((await team.trainee.call('POST', `/api/v1/client/checks/${id}`, { answers })).status).toBe(403)
    await team.trainee.ok('POST', '/api/v1/client/consents', { kind: 'health', granted: true, textVersion: '1' })
    expect((await team.trainee.call('POST', `/api/v1/client/checks/${id}`, { answers: { sonno: answers.sonno } })).status).toBe(422)
    await team.trainee.ok('POST', `/api/v1/client/checks/${id}`, { answers })
    await team.trainee.ok('POST', `/api/v1/client/checks/${id}`, { answers })
    await team.coach.ok('POST', `/api/v1/checks/${id}/reply`, { reply: 'Bene così' })
    const state = await team.trainee.ok('GET', '/api/v1/client/state')
    expect(state.checks).toHaveLength(2)
    expect(state.checks.find((c: any) => c.id === id).reply).toBe('Bene così')
    expect(state.measurements).toMatchObject([{ kind: 'weight', value: '71.4' }])
    await team.trainee.ok('POST', '/api/v1/client/consents', { kind: 'health', granted: false, textVersion: '1' })
    expect((await team.trainee.call('PUT', '/api/v1/client/measurements', { id: newId(), kind: 'waist', value: '80', measuredOn: '2026-12-25' })).status).toBe(403)
  })

  it('importa da Health Connect senza doppioni e senza toccare i pesi scritti a mano', async () => {
    const { trainee, coach, clientId } = team
    const start = Date.UTC(2024, 4, 1, 17)
    const run = { externalId: 'hc-1', kind: 'running', startedAt: start, endedAt: start + 1_800_000, source: 'com.google.android.apps.fitness' }
    const body = { weights: [{ measuredOn: '2024-05-01', value: '80.2' }, { measuredOn: '2024-05-02', value: '80' }], activities: [run] }
    expect((await trainee.call('POST', '/api/v1/client/health', body)).status).toBe(403)
    await trainee.ok('POST', '/api/v1/client/consents', { kind: 'health', granted: true, textVersion: '1' })
    await trainee.ok('POST', '/api/v1/client/consents', { kind: 'import', granted: true, textVersion: '1' })
    await trainee.ok('PUT', '/api/v1/client/measurements', { id: newId(), kind: 'weight', value: '79', measuredOn: '2024-05-02' })
    for (let i = 0; i < 2; i++) await trainee.ok('POST', '/api/v1/client/health', body)
    // Una correzione nell'app di origine aggiorna ciò che era importato.
    await trainee.ok('POST', '/api/v1/client/health', { weights: [{ measuredOn: '2024-05-01', value: '81' }], activities: [{ ...run, endedAt: start + 2_400_000 }] })
    const seen = async () => {
      const d = await coach.ok('GET', `/api/v1/clients/${clientId}`)
      return { activities: d.activities, weights: d.measurements.filter((m: any) => m.measuredOn.startsWith('2024')).map((m: any) => [m.measuredOn, Number(m.value)]) }
    }
    expect(await seen()).toMatchObject({ activities: [{ kind: 'running', endedAt: start + 2_400_000 }], weights: [['2024-05-01', 81], ['2024-05-02', 79]] })
    expect((await trainee.ok('GET', '/api/v1/client/state')).activities).toHaveLength(1)
    expect((await trainee.ok('GET', '/api/v1/account/export')).activities).toHaveLength(1)
    expect((await trainee.call('POST', '/api/v1/client/health', { weights: [{ measuredOn: '2024-05-01', value: '9000' }], activities: [] })).status).toBe(400)

    // Eliminare toglie solo ciò che era importato.
    await trainee.ok('DELETE', '/api/v1/client/health')
    expect(await seen()).toEqual({ activities: [], weights: [['2024-05-02', 79]] })
    expect((await trainee.call('POST', '/api/v1/client/health', body)).status).toBe(403)
  })

  it('obiettivo calorico: il cliente vede quello in vigore, il coach anche i precedenti', async () => {
    const { trainee, coach, clientId } = team
    const path = `/api/v1/clients/${clientId}/nutrition`
    const target = { kcal: 2100, protein: 130, carbs: 240, fat: 68, note: 'Proteine in ogni pasto' }
    const seen = async () => (await trainee.ok('GET', '/api/v1/client/state')).nutrition
    expect(await seen()).toBeNull()
    await coach.ok('PUT', path, target)
    expect(await seen()).toMatchObject(target)
    // Correggere la nota non crea un nuovo obiettivo; cambiare i numeri sì.
    await coach.ok('PUT', path, { ...target, note: 'Bevi di più' })
    await Promise.all([1900, 1950].map(kcal => coach.ok('PUT', path, { ...target, kcal })))
    const { nutrition } = await coach.ok('GET', `/api/v1/clients/${clientId}`)
    expect(nutrition).toHaveLength(3)
    expect(nutrition.filter((n: any) => n.until === null)).toHaveLength(1)
    expect(nutrition.at(-1)).toMatchObject({ kcal: 2100, note: 'Bevi di più' })
    expect((await coach.call('PUT', path, { ...target, kcal: 200 })).status).toBe(400)
    expect((await trainee.call('PUT', path, target)).status).toBe(403)
    await coach.ok('DELETE', path)
    expect(await seen()).toBeNull()
    expect((await trainee.ok('GET', '/api/v1/account/export')).nutrition).toHaveLength(3)
  })

  it('dopo mezzanotte vale il giorno di chi scrive, entro un fuso orario', async () => {
    const { trainee, coach, clientId } = team
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
    const [template] = await coach.ok('GET', '/api/v1/check-templates')
    const { id } = await coach.ok('POST', `/api/v1/clients/${clientId}/checks`, { templateId: template.id, dueOn: tomorrow, everyDays: null })
    const waiting = async (day: string) => (await coach.ok('GET', `/api/v1/checks${day}`)).waiting.some((c: any) => c.id === id)
    expect([await waiting(''), await waiting(`?day=${tomorrow}`)]).toEqual([false, true])
    const { questions } = (await trainee.ok('GET', '/api/v1/client/state')).checks.find((c: any) => c.id === id)
    const values: Record<string, unknown> = { scale: 6, yesno: false, weight: '70.2', number: '7' }
    const answers = Object.fromEntries(questions.filter((q: any) => q.kind in values).map((q: any) => [q.id, { kind: q.kind, value: values[q.kind] }]))
    expect((await trainee.call('POST', `/api/v1/client/checks/${id}`, { answers, day: '2030-01-01' })).status).toBe(400)
    await trainee.ok('POST', `/api/v1/client/checks/${id}`, { answers, day: tomorrow })
    expect((await trainee.ok('GET', '/api/v1/client/state')).measurements).toContainEqual(expect.objectContaining({ value: '70.2', measuredOn: tomorrow }))
  })

  it('le note private non arrivano mai al cliente', async () => {
    await team.coach.ok('PATCH', `/api/v1/clients/${team.clientId}`, { privateNote: 'riservatissimo' })
    for (const path of ['client/state', 'account/export', 'me']) expect((await team.trainee.call('GET', `/api/v1/${path}`)).text).not.toContain('riservatissimo')
  })

  it('gli errori di validazione nominano il campo, mai il valore', async () => {
    const reply = await team.coach.call('POST', '/api/v1/clients', { name: '', goal: 'valore-sensibile'.repeat(100) })
    expect(reply.status).toBe(400)
    expect(reply.text).not.toContain('valore-sensibile')
  })

  it('un cliente elimina l\'account: serve la password e non resta nulla', async () => {
    const gone = await createTeam('Dario')
    await sync(gone.trainee, [startOperation(gone)])
    expect((await gone.trainee.call('DELETE', '/api/v1/account', { password: 'sbagliata' })).status).toBe(403)
    await gone.trainee.ok('DELETE', '/api/v1/account', { password: 'una-password-lunga' })
    expect((await gone.trainee.call('GET', '/api/v1/me')).status).toBe(401)
    const { rows } = await db.execute<{ n: number }>(sql`select (select count(*) from workout_session where client_id = ${gone.clientId})::int + (select count(*) from "user" where email = ${gone.trainee.email})::int as n`)
    expect(rows[0]!.n).toBe(0)
  })
})

describe('abbonamento', () => {
  const event = async (customer: string, status: string, end: number, secret = WEBHOOK_SECRET) => {
    const payload = JSON.stringify({ id: 'evt', object: 'event', type: 'customer.subscription.updated', data: { object: { object: 'subscription', customer, status, items: { data: [{ current_period_end: end }] } } } })
    return fetch(`${BASE}/api/v1/billing/webhook`, { method: 'POST', body: payload, headers: { 'stripe-signature': Stripe.webhooks.generateTestHeaderString({ payload, secret }) } })
  }
  it('scaduto: il coach legge ma non scrive, il cliente continua a registrare. Il webhook firmato lo riattiva', async () => {
    const late = await createTeam('Elena')
    await db.execute(sql`update organization set trial_ends_at = now() - interval '1 day', stripe_customer_id = 'cus_elena' where name = 'Studio Elena'`)
    expect((await late.coach.call('POST', '/api/v1/clients', { name: 'x' })).status).toBe(402)
    expect((await late.coach.call('GET', `/api/v1/clients/${late.clientId}`)).status).toBe(200)
    const session = newId()
    expect((await sync(late.trainee, [startOperation(late, session), setOperation(session, 0)])).results.every((r: any) => r.outcome.status === 'applied')).toBe(true)
    expect((await event('cus_elena', 'active', Date.now() / 1000 + 9999, 'whsec_falso')).status).toBe(400)
    expect((await late.coach.call('POST', '/api/v1/clients', { name: 'x' })).status).toBe(402)
    expect((await event('cus_elena', 'active', Math.floor(Date.now() / 1000) + 9999)).status).toBe(200)
    expect((await late.coach.call('POST', '/api/v1/clients', { name: 'x' })).status).toBe(200)
  })

  it('senza chiavi Stripe lo dice, non finge', async () => {
    const coach = await createCoach('Fabio')
    expect((await coach.call('POST', '/api/v1/billing/checkout')).status).toBe(503)
  })
})
