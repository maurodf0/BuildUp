import { newId } from '@buildup/shared'
import type { SyncOperation } from '@buildup/shared'
import { sql } from 'drizzle-orm'
import { afterAll, describe, expect, it } from 'vitest'
import { createDatabase } from '../server/db/client.ts'
import type { Person } from './helpers.ts'
import { createTeam, setOperation, startOperation, sync } from './helpers.ts'
import { TEST_URL } from './server.ts'

const db = createDatabase(TEST_URL)
afterAll(() => db.pool.end())
const detail = (sessionId: string, entityId: string, rir: number | null, extra: { weightKg: string | null, amount: number }[] = []): SyncOperation =>
  ({ kind: 'set.detail', opId: newId(), entityId, createdAt: Date.now(), payload: { sessionId, rir, extra } })
const pain = (sessionId: string | null, over = {}): SyncOperation =>
  ({ kind: 'pain.put', opId: newId(), entityId: newId(), createdAt: Date.now(), payload: { sessionId, exerciseId: 'base-panca-piana-con-bilanciere', exerciseName: 'Panca piana', area: 'shoulder', level: 2, note: 'Al terzo giro', at: Date.now(), ...over } })
const consent = (p: Person, textVersion = '2027-02') => p.ok('POST', '/api/v1/client/consents', { kind: 'health', granted: true, textVersion })

describe('sforzo e mini-serie', () => {
  it('arrivano una volta sola, non toccano la serie e restano nello storico delle modifiche', async () => {
    const team = await createTeam('Sara')
    const session = newId()
    const set = setOperation(session, 0, { weightKg: '80' })
    const first = detail(session, set.entityId, 1, [{ weightKg: '65', amount: 7 }])
    await sync(team.trainee, [startOperation(team, session), set, first])
    // La risposta si perde: il telefono rimanda la stessa operazione, poi una correzione.
    await sync(team.trainee, [first])
    const { results } = await sync(team.trainee, [detail(session, set.entityId, 2, [{ weightKg: '65', amount: 7 }, { weightKg: '52.5', amount: 6 }])])
    expect(results[0].outcome).toEqual({ status: 'applied' })
    const { sessions: [saved] } = await team.coach.ok('GET', `/api/v1/clients/${team.clientId}`)
    expect(saved.sets).toMatchObject([{ weightKg: '80', amount: 8, rev: 1, rir: 2, extra: [{ weightKg: '65', amount: 7 }, { weightKg: '52.5', amount: 6 }] }])
    const { rows } = await db.execute<{ detail: { rir: number } | null }>(sql`select detail from set_log_revision where set_id = ${set.entityId} order by received_at`)
    expect(rows.map(r => r.detail?.rir ?? null)).toEqual([null, 1, 2])
    // La serie principale si corregge ancora partendo dalla sua revisione: lo sforzo non crea conflitti.
    const edit = await sync(team.trainee, [setOperation(session, 0, { entityId: set.entityId, baseRev: 1, weightKg: '82.5' })])
    expect(edit.results[0].outcome).toMatchObject({ status: 'applied', rev: 2 })
    expect((await team.trainee.ok('GET', '/api/v1/client/state')).sessions[0].sets[0]).toMatchObject({ weightKg: '82.5', rir: 2 })
  })
  it('non si scrive sulla serie di un altro', async () => {
    const [a, b] = [await createTeam('Anna'), await createTeam('Bruno')]
    const [mine, theirs] = [newId(), newId()]
    const set = setOperation(mine, 0)
    await sync(a.trainee, [startOperation(a, mine), set])
    await sync(b.trainee, [startOperation(b, theirs)])
    const { results } = await sync(b.trainee, [detail(mine, set.entityId, 0), detail(theirs, set.entityId, 0)])
    expect(results.map((r: any) => r.outcome.reason)).toEqual(['unknown_session', 'unknown_set'])
    expect((await a.coach.ok('GET', `/api/v1/clients/${a.clientId}`)).sessions[0].sets[0].rir).toBeNull()
  })
})

describe('fastidi', () => {
  it('serve il consenso; poi il coach li vede in Oggi finché non li gestisce', async () => {
    const team = await createTeam('Sara')
    const session = newId()
    await sync(team.trainee, [startOperation(team, session)])
    expect((await sync(team.trainee, [pain(session)])).results[0].outcome).toEqual({ status: 'rejected', reason: 'invalid' })
    await consent(team.trainee, '2027-01')
    expect((await sync(team.trainee, [pain(session)])).results[0].outcome.status).toBe('rejected')
    await consent(team.trainee)
    const op = pain(session, { level: 3 })
    await sync(team.trainee, [op])
    await sync(team.trainee, [op])
    const [listed, ...rest] = (await team.coach.ok('GET', '/api/v1/today')).pains
    expect(rest).toEqual([])
    expect(listed).toMatchObject({ clientId: team.clientId, area: 'shoulder', level: 3, exercise: 'Panca piana' })
    await team.coach.ok('PATCH', `/api/v1/pains/${listed.id}`, { handled: true })
    expect((await team.coach.ok('GET', '/api/v1/today')).pains).toEqual([])
    expect((await team.coach.ok('GET', `/api/v1/clients/${team.clientId}`)).pains).toMatchObject([{ sessionId: session, handled: true, note: 'Al terzo giro' }])
    expect((await team.trainee.ok('GET', '/api/v1/client/state')).pains).toHaveLength(1)
  })
})

describe('scheda iniziale, limitazioni e pliche', () => {
  it('il cliente la compila con il consenso aggiornato; le limitazioni del coach non gli arrivano', async () => {
    const { coach, trainee, clientId, programId } = await createTeam('Sara')
    const person = { level: 'some', days: 3, minutes: 60, equipment: ['manubri'], sports: 'Nuoto', injuries: 'Menisco nel 2019', certificateOn: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10) }
    await consent(trainee, '2027-01')
    expect((await trainee.call('PUT', '/api/v1/client/person', person)).status).toBe(403)
    await consent(trainee)
    await trainee.ok('PUT', '/api/v1/client/person', person)
    expect((await trainee.call('PUT', '/api/v1/client/person', { ...person, days: 9 })).status).toBe(400)
    await coach.ok('PATCH', `/api/v1/clients/${clientId}`, { limits: { areas: [{ area: 'knee', note: 'Solo mezza corsa' }], avoid: ['x'] } })
    expect(await coach.ok('GET', `/api/v1/programs/${programId}`)).toMatchObject({ person, limits: { avoid: ['x'] } })
    expect((await coach.ok('GET', '/api/v1/today')).certificates).toMatchObject([{ id: clientId, expired: false }])
    const state = await trainee.call('GET', '/api/v1/client/state')
    expect(state.text).toContain('Menisco')
    expect(state.text).not.toContain('Solo mezza corsa')
    expect((await trainee.ok('GET', '/api/v1/account/export')).profile).toMatchObject({ person, limits: { avoid: ['x'] } })
  })
  it('pliche: una rilevazione al giorno, che si corregge', async () => {
    const { coach, trainee, clientId } = await createTeam('Sara')
    const put = (values: object) => coach.ok('PUT', `/api/v1/clients/${clientId}/folds`, { measuredOn: '2026-12-20', values })
    await put({ chest: 9, thigh: 18.5 })
    await put({ chest: 8, thigh: 18.5 })
    const { folds: [saved, ...rest] } = await coach.ok('GET', `/api/v1/clients/${clientId}`)
    expect(rest).toEqual([])
    expect(saved.values).toEqual({ chest: 8, thigh: 18.5 })
    expect((await trainee.ok('GET', '/api/v1/client/state')).folds).toHaveLength(1)
    await coach.ok('DELETE', `/api/v1/folds/${saved.id}`)
    expect((await coach.ok('GET', `/api/v1/clients/${clientId}`)).folds).toEqual([])
  })
})

describe('fasi e chi rallenta', () => {
  it('Oggi ricorda la fase che sta per cominciare e chi si allena meno del solito', async () => {
    const team = await createTeam('Sara')
    const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)
    const phases = { startsOn: day(-18), phases: [{ id: 'a', kind: 'volume', weeks: 3, note: '' }, { id: 'b', kind: 'deload', weeks: 1, note: '' }] }
    await team.coach.ok('PATCH', `/api/v1/clients/${team.clientId}`, { phases })
    expect((await team.trainee.ok('GET', '/api/v1/client/state')).phases).toEqual(phases)
    // Tre volte a settimana per un mese, poi una sola in due settimane.
    for (const ago of [3, 16, 18, 20, 23, 25, 27, 30, 32, 34, 37, 39, 41]) {
      const id = newId()
      const at = Date.now() - ago * 86_400_000
      await sync(team.trainee, [startOperation(team, id, at), { kind: 'session.finish', opId: newId(), entityId: id, createdAt: at, payload: { endedAt: at + 1, status: 'completed' } }])
    }
    const today = await team.coach.ok('GET', '/api/v1/today')
    expect(today.phases).toEqual([{ id: team.clientId, name: 'Cliente di Sara', kind: 'deload', startsOn: day(3) }])
    expect(today.slowing).toEqual([{ id: team.clientId, name: 'Cliente di Sara', recent: 0.5, before: 3 }])
    expect(today.idle).toEqual([])
  })
})

describe('un modello su più clienti', () => {
  it('aggiorna chi ce l\'ha già tenendo i suoi carichi, crea la scheda agli altri, e pubblica', async () => {
    const team = await createTeam('Sara')
    const { coach } = team
    const { id: template } = await coach.ok('POST', '/api/v1/programs', { name: 'Forza', clientId: null, copyOf: team.programId })
    const { id: other } = await coach.ok('POST', '/api/v1/clients', { name: 'Luca', goal: '' })
    const { id: own } = await coach.ok('POST', '/api/v1/programs', { name: 'Forza', clientId: team.clientId, copyOf: template })
    const mine = await coach.ok('GET', `/api/v1/programs/${own}`)
    mine.draft.days[0].blocks[0].slots[0].load = '92.5'
    await coach.ok('PUT', `/api/v1/programs/${own}/draft`, { baseRev: 1, draft: mine.draft, endsOn: null })
    await coach.ok('POST', `/api/v1/programs/${own}/publish`)
    const model = await coach.ok('GET', `/api/v1/programs/${template}`)
    model.draft.days[0].blocks[0].slots[0].sets = 6
    model.draft.days[0].blocks[0].slots[0].technique = { kind: 'drop', rounds: 2, percent: 20, seconds: 15, sets: 'last' }
    await coach.ok('PUT', `/api/v1/programs/${template}/draft`, { baseRev: 1, draft: model.draft, endsOn: null })

    const list = await coach.ok('GET', `/api/v1/programs/${template}/clients`)
    expect(list.map((x: any) => [x.name, x.program?.id ?? null, x.program?.pending ?? null])).toEqual([['Cliente di Sara', own, false], ['Luca', null, null]])
    // Un cliente sbagliato nell'elenco ferma tutto: nessuno resta a metà.
    expect((await coach.call('POST', `/api/v1/programs/${template}/apply`, { clientIds: [team.clientId, newId()], publish: true })).status).toBe(404)
    expect((await coach.ok('GET', `/api/v1/programs/${own}`)).draft.days[0].blocks[0].slots[0].sets).not.toBe(6)
    expect(await coach.ok('POST', `/api/v1/programs/${template}/apply`, { clientIds: [team.clientId, other], publish: true })).toEqual({ updated: 1, created: 1 })
    const slot = (await team.trainee.ok('GET', '/api/v1/client/state')).program.content.days[0].blocks[0].slots[0]
    expect(slot).toMatchObject({ sets: 6, load: '92.5', technique: { kind: 'drop' } })
    expect((await coach.ok('GET', `/api/v1/clients/${other}`)).programs).toMatchObject([{ name: 'Forza', publishedRev: 1 }])
    const pdf = await coach.call('GET', `/api/v1/programs/${own}/pdf`)
    expect(pdf.status).toBe(200)
  })
  it('un modello altrui non esiste', async () => {
    const [a, b] = [await createTeam('Anna'), await createTeam('Bruno')]
    const { id } = await a.coach.ok('POST', '/api/v1/programs', { name: 'Segreto', clientId: null })
    expect((await b.coach.call('POST', `/api/v1/programs/${id}/apply`, { clientIds: [b.clientId], publish: false })).status).toBe(404)
    const { id: own } = await b.coach.ok('POST', '/api/v1/programs', { name: 'Mio', clientId: null })
    expect((await b.coach.call('POST', `/api/v1/programs/${own}/apply`, { clientIds: [a.clientId], publish: false })).status).toBe(404)
  })
})
