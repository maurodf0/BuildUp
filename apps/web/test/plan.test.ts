import { newId } from '@buildup/shared'
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDatabase } from '../server/db/client.ts'
import { content, createTeam, Person, setOperation, startOperation, sync } from './helpers.ts'
import type { Team } from './helpers.ts'
import { TEST_URL } from './server.ts'

const db = createDatabase(TEST_URL)
afterAll(() => db.pool.end())
const DAY = 86_400_000
const iso = (days = 0) => new Date(Date.now() + days * DAY).toISOString().slice(0, 10)
const PANCA = 'base-panca-piana-con-bilanciere'
/** Un allenamento concluso `days` giorni fa, con le serie indicate. */
async function train(team: Team, days: number, sets: { weightKg: string, amount: number, rir?: number }[]) {
  const id = newId()
  await sync(team.trainee, [startOperation(team, id), ...sets.map((s, i) => setOperation(id, i, s))])
  await db.execute(sql`update workout_session set started_at = now() - ${`${days} days`}::interval, ended_at = now() - ${`${days} days`}::interval + interval '1 hour', status = 'completed' where id = ${id}`)
  await db.execute(sql`update set_log set performed_at = now() - ${`${days} days`}::interval, rir = ${sets[0]!.rir ?? null} where session_id = ${id}`)
  return id
}
const detail = (team: Team) => team.coach.ok('GET', `/api/v1/clients/${team.clientId}`)
const state = (team: Team) => team.trainee.ok('GET', '/api/v1/client/state')

describe('percorsi', () => {
  let a: Team
  let templates: string[]
  let checkId: string
  const template = async (name: string, draft = content(name)) => {
    const { id } = await a.coach.ok('POST', '/api/v1/programs', { name, clientId: null })
    await a.coach.ok('PUT', `/api/v1/programs/${id}/draft`, { baseRev: 1, draft, endsOn: null })
    return id as string
  }
  const create = async (body: object) => (await a.coach.ok('POST', '/api/v1/paths', { name: 'Otto settimane', weeks: 8, ...body })).id as string
  beforeAll(async () => {
    a = await createTeam('Percorsi')
    templates = [await template('Blocco uno'), await template('Blocco due')]
    checkId = (await a.coach.ok('POST', '/api/v1/check-templates', { name: 'Controllo', questions: [{ id: 'q', label: 'Come va?', kind: 'scale', required: true }] })).id
  })
  it('parte alla data giusta, una volta sola, e avanza anche se nessuno apre il pannello', async () => {
    const id = await create({ content: {
      programs: [{ id: 'uno', week: 1, templateId: templates[0] }, { id: 'due', week: 5, templateId: templates[1] }], checks: [{ id: 'c', week: 1, templateId: checkId, everyWeeks: 4 }],
      phases: [{ id: 'f', kind: 'volume', weeks: 8 }], habits: { steps: 9000, sleep: null, water: null }, weeklyWorkouts: 3,
    } })
    await a.coach.ok('POST', `/api/v1/paths/${id}/assign`, { clientIds: [a.clientId], startsOn: iso(), renew: true })
    const first = await state(a)
    expect(first.program.content.name).toBe('Blocco uno')
    expect(first.path).toEqual({ name: 'Otto settimane', startsOn: iso(), weeks: 8 })
    expect(first.habits.steps).toBe(9000)
    expect(first.checks).toMatchObject([{ name: 'Controllo', dueOn: iso(6) }])
    const found = await detail(a)
    expect(found).toMatchObject({ weeklyWorkouts: 3, renewsOn: iso(55), phases: { startsOn: iso() } })
    // Il blocco successivo è già una bozza da adattare, ma il cliente non la vede.
    expect(found.path.steps.map((s: any) => [s.kind, s.week, s.state])).toEqual([['program', 1, 'done'], ['goals', 1, 'done'], ['check', 1, 'done'], ['program', 5, 'waiting'], ['check', 5, 'waiting']])
    expect(found.programs.find((p: any) => p.name === 'Blocco due')).toMatchObject({ publishedRev: null, endsOn: iso(55) })
    expect(JSON.stringify(first)).not.toContain('Blocco due')

    // Passano quattro settimane: si sposta l'inizio, poi il server avanza da solo, due volte insieme.
    await db.execute(sql`update client_path set next_on = current_date, steps = (select jsonb_agg(case when s ->> 'state' = 'waiting' then s || jsonb_build_object('on', current_date::text, 'until', (current_date + 6)::text) else s end) from jsonb_array_elements(steps) s) where client_id = ${a.clientId}`)
    await Promise.all([state(a), a.coach.ok('GET', '/api/v1/today'), state(a)])
    const later = await state(a)
    expect(later.program.content.name).toBe('Blocco due')
    expect(later.checks).toHaveLength(2)
    expect((await detail(a)).path.steps.every((s: any) => s.state === 'done')).toBe(true)
  })
  it('un percorso nuovo chiude il precedente, e chi comincia a metà riceve solo la scheda in corso', async () => {
    const id = await create({ name: 'Cominciato prima', content: { programs: [{ id: 'uno', week: 1, templateId: templates[0] }, { id: 'due', week: 3, templateId: templates[1] }], checks: [{ id: 'c', week: 1, templateId: checkId, everyWeeks: null }] } })
    const before = (await state(a)).checks.length
    await a.coach.ok('POST', `/api/v1/paths/${id}/assign`, { clientIds: [a.clientId], startsOn: iso(-20) })
    const { path } = await detail(a)
    expect(path).toMatchObject({ name: 'Cominciato prima', week: 3 })
    expect(path.steps.map((s: any) => s.state)).toEqual(['skipped', 'skipped', 'done'])
    expect((await state(a)).checks).toHaveLength(before)
    expect((await db.execute(sql`select count(*)::int as n from client_path where client_id = ${a.clientId} and stopped_at is null`)).rows[0]).toEqual({ n: 1 })
  })
  it('una scheda svuotata resta in attesa e si vede in Oggi; corretta, parte', async () => {
    const id = await create({ name: 'Con un buco', content: { programs: [{ id: 'uno', week: 2, templateId: templates[0] }] } })
    await a.coach.ok('POST', `/api/v1/paths/${id}/assign`, { clientIds: [a.clientId], startsOn: iso() })
    const [step] = (await detail(a)).path.steps
    expect(step.state).toBe('waiting')
    await a.coach.ok('PUT', `/api/v1/programs/${step.programId}/draft`, { baseRev: 1, draft: { name: 'x', days: [] }, endsOn: null })
    await db.execute(sql`update client_path set next_on = current_date, steps = jsonb_set(steps, '{0,on}', to_jsonb(current_date::text)) where client_id = ${a.clientId} and stopped_at is null`)
    const today = await a.coach.ok('GET', '/api/v1/today')
    expect(today.paths).toMatchObject([{ id: a.clientId, state: 'late', programId: step.programId }])
    await a.coach.ok('PUT', `/api/v1/programs/${step.programId}/draft`, { baseRev: 2, draft: content('Corretta'), endsOn: null })
    expect((await state(a)).program.programId).toBe(step.programId)
    expect((await a.coach.ok('GET', '/api/v1/today')).paths).toEqual([])
  })
  it('non si assegna ciò che non si può seguire', async () => {
    const empty = await create({ content: {} })
    expect(await a.coach.call('POST', `/api/v1/paths/${empty}/assign`, { clientIds: [a.clientId], startsOn: iso() })).toMatchObject({ status: 422 })
    const blank = await template('Vuoto', { name: 'Vuoto', exercises: [], days: [] })
    const broken = await create({ content: { programs: [{ id: 'x', week: 1, templateId: blank }] } })
    expect((await a.coach.call('POST', `/api/v1/paths/${broken}/assign`, { clientIds: [a.clientId], startsOn: iso() })).body.data.fields).toEqual(['Vuoto'])
    expect((await a.coach.call('POST', '/api/v1/paths', { name: 'x', weeks: 4, content: { programs: [{ id: 'x', week: 1, templateId: a.programId }] } })).status).toBe(404)
    expect((await a.trainee.call('GET', '/api/v1/paths')).status).toBe(403)
  })
  it('fermarlo lascia ciò che è già partito', async () => {
    await a.coach.ok('DELETE', `/api/v1/clients/${a.clientId}/path`)
    expect((await detail(a)).path).toBeNull()
    expect((await state(a)).program).not.toBeNull()
    expect((await a.coach.call('DELETE', `/api/v1/clients/${a.clientId}/path`)).status).toBe(404)
  })
})

describe('carichi fermi', () => {
  let a: Team
  beforeAll(async () => {
    a = await createTeam('Fermi')
    for (const days of [22, 15, 8, 1]) await train(a, days, [{ weightKg: '80', amount: 8, rir: 1 }, { weightKg: '80', amount: 8 }])
  })
  it('propone come sbloccarlo, e il cliente non vede nulla finché il coach non sceglie', async () => {
    const { stalls: [stall] } = await detail(a)
    expect(stall).toMatchObject({ exerciseId: PANCA, weeks: 4, advice: 'deload', weightKg: '80', rir: 1, previews: { raise: { load: '82.5' }, deload: { load: '72.5' }, reps: { target: { min: 4, max: 6 } } } })
    expect((await a.coach.ok('GET', '/api/v1/today')).stalls).toMatchObject([{ id: a.clientId, exercises: [expect.stringContaining('Panca')] }])
    expect((await state(a)).program.id).toBe(a.program.id)
    expect((await a.trainee.call('GET', '/api/v1/client/state')).text).not.toContain('stall')
  })
  it('la scelta pubblica una versione nuova senza toccare lo storico, e non si ripropone', async () => {
    const body = { exerciseId: PANCA, choice: 'deload' }
    const twice = await Promise.all([a.coach.call('POST', `/api/v1/clients/${a.clientId}/stalls`, body), a.coach.call('POST', `/api/v1/clients/${a.clientId}/stalls`, body)])
    expect(twice.map(r => r.status).sort()).toEqual([200, 409])
    const now = await state(a)
    expect(now.program.number).toBe(2)
    expect(now.program.content.days[0].blocks[0].slots[0]).toMatchObject({ load: '72.5', progression: { step: '2.5', when: 'top' } })
    expect(now.sessions[0].snapshot.day.blocks[0].slots[0].load).toBeUndefined()
    expect((await detail(a)).stalls).toEqual([])
  })
  it('con una variante cambia esercizio, e rifiuta quelli di un altro studio', async () => {
    const b = await createTeam('Variante')
    const other = await a.coach.ok('POST', '/api/v1/exercises', { name: 'Suo', muscle: 'petto', equipment: 'cavi', measure: 'reps', loaded: true, step: '2.5', loadNote: null, videoUrl: null })
    for (const days of [22, 15, 8, 1]) await train(b, days, [{ weightKg: '60', amount: 8, rir: 4 }])
    expect((await detail(b)).stalls[0].advice).toBe('raise')
    const choose = (variantId?: string) => b.coach.call('POST', `/api/v1/clients/${b.clientId}/stalls`, { exerciseId: PANCA, choice: 'variant', variantId })
    expect((await choose(other.id)).status).toBe(422)
    expect((await choose()).status).toBe(400)
    expect((await choose('base-chest-press')).status).toBe(200)
    const { program } = await state(b)
    expect(program.content.days.map((d: any) => d.blocks[0].slots[0])).toMatchObject([{ exerciseId: 'base-chest-press', alternatives: [] }, { exerciseId: 'base-chest-press', alternatives: [] }])
    expect(program.content.exercises.map((e: any) => e.id)).toContain('base-chest-press')
  })
})

describe('obiettivi con data', () => {
  let a: Team
  const goal = { kind: 'lift', exerciseId: PANCA, reps: 1, target: '100', startsOn: iso(), dueOn: iso(60) }
  beforeAll(async () => {
    a = await createTeam('Obiettivi')
    await train(a, 3, [{ weightKg: '75', amount: 6 }])
  })
  it('parte dalla stima attuale e si raggiunge solo sollevando davvero', async () => {
    await a.coach.ok('POST', `/api/v1/clients/${a.clientId}/goals`, goal)
    expect((await state(a)).goals).toMatchObject([{ kind: 'lift', target: 100, start: 90, current: 90, state: 'ok', name: expect.stringContaining('Panca') }])
    const id = newId()
    await sync(a.trainee, [startOperation(a, id), setOperation(id, 0, { weightKg: '95', amount: 3 })])
    expect((await detail(a)).goals[0]).toMatchObject({ current: 104.5, state: 'ok', reachedOn: null })
    await sync(a.trainee, [setOperation(id, 1, { weightKg: '100', amount: 1 })])
    expect((await detail(a)).goals[0]).toMatchObject({ state: 'reached', reachedOn: iso() })
  })
  it('non accetta date passate né un traguardo già superato', async () => {
    const post = (over: object) => a.coach.call('POST', `/api/v1/clients/${a.clientId}/goals`, { ...goal, ...over })
    expect((await post({ target: '90' })).body.statusMessage).toBe('goal_reached')
    expect((await post({ startsOn: iso(-30), dueOn: iso(-1) })).body.statusMessage).toBe('goal_past')
    expect((await post({ exerciseId: 'inventato' })).status).toBe(422)
  })
  it('con un coach il cliente li legge; chi si allena da solo li scrive', async () => {
    expect((await a.trainee.call('POST', '/api/v1/client/goals', goal)).body.statusMessage).toBe('coach_decides')
    const [{ id }] = (await state(a)).goals
    expect((await a.trainee.call('DELETE', `/api/v1/client/goals/${id}`)).status).toBe(403)
    expect((await state(a)).goals).toHaveLength(1)
    const solo = await Person.create('Sola')
    await solo.ok('POST', '/api/v1/solo')
    const own = await solo.ok('POST', '/api/v1/client/goals', goal)
    expect((await solo.ok('GET', '/api/v1/client/state')).goals).toMatchObject([{ id: own.id, state: 'nodata' }])
    await solo.ok('DELETE', `/api/v1/client/goals/${own.id}`)
    expect((await solo.ok('GET', '/api/v1/client/state')).goals).toEqual([])
    expect((await solo.call('POST', '/api/v1/client/goals', { ...goal, kind: 'weight', exerciseId: null, target: '70' })).status).toBe(403)
  })
})

it('un aumento improvviso di carico si vede in Oggi', async () => {
  const a = await createTeam('Salto')
  const sets = (n: number) => Array.from({ length: n }, () => ({ weightKg: '50', amount: 10 }))
  for (const days of [35, 28, 21, 14]) await train(a, days, sets(10))
  expect((await a.coach.ok('GET', '/api/v1/today')).jumps).toEqual([])
  await train(a, 7, sets(20))
  expect((await a.coach.ok('GET', '/api/v1/today')).jumps).toMatchObject([{ id: a.clientId, kind: 'sets', value: 20, usual: 10 }])
})
