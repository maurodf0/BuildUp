import { HABITS_CONSENT, EATEN_CONSENT, newId } from '@buildup/shared'
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDatabase } from '../server/db/client.ts'
import { createTeam, setOperation, startOperation, sync } from './helpers.ts'
import type { Team } from './helpers.ts'
import { TEST_URL } from './server.ts'

const db = createDatabase(TEST_URL)
afterAll(() => db.pool.end())
let a: Team
const DAY = 86_400_000
const iso = (at: number) => new Date(at).toISOString().slice(0, 10)
const read = (weeks = 4) => a.coach.ok('GET', `/api/v1/clients/${a.clientId}/adherence?weeks=${weeks}`)

beforeAll(async () => {
  a = await createTeam('Aderenza')
  const id = newId()
  const [start, set] = [startOperation(a, id), setOperation(id, 0)]
  await sync(a.trainee, [start, set])
  // L'allenamento è di due settimane fa: così esistono settimane intere da contare.
  await db.execute(sql`update workout_session set started_at = now() - interval '14 days', ended_at = now() - interval '14 days' + interval '1 hour', status = 'completed' where id = ${id}`)
})

describe('aderenza', () => {
  it('conta allenamenti e serie, e dichiara da dove viene il numero chiesto', async () => {
    const found = await read()
    expect(found).toMatchObject({ custom: false, joined: true })
    expect(found.perWeek).toBeGreaterThan(0)
    expect(found.areas.workouts.done).toBe(1)
    expect(found.areas.sets.done).toBe(1)
    expect(found.skipped).toBe(found.areas.workouts.of - 1)
    expect(found.score).toBeGreaterThan(0)
    expect(found.areas.calories).toBeUndefined()
  })
  it('il coach può chiedere un numero diverso dai giorni della scheda', async () => {
    await a.coach.ok('PATCH', `/api/v1/clients/${a.clientId}`, { weeklyWorkouts: 1 })
    expect(await read()).toMatchObject({ perWeek: 1, custom: true })
    expect((await a.coach.call('PATCH', `/api/v1/clients/${a.clientId}`, { weeklyWorkouts: 9 })).status).toBe(400)
  })
  it('le calorie scritte a mano chiedono il consenso che le nomina', async () => {
    const items = [{ day: iso(Date.now() - DAY), kind: 'eaten', value: 2050 }]
    await a.trainee.ok('POST', '/api/v1/client/consents', { kind: 'health', granted: true, textVersion: HABITS_CONSENT })
    expect((await a.trainee.call('PUT', '/api/v1/client/daily', { items })).status).toBe(403)
    await a.trainee.ok('POST', '/api/v1/client/consents', { kind: 'health', granted: true, textVersion: EATEN_CONSENT })
    await a.trainee.ok('PUT', '/api/v1/client/daily', { items })
    await a.coach.ok('PUT', `/api/v1/clients/${a.clientId}/nutrition`, { kcal: 2000, protein: 120, carbs: 200, fat: 80, note: '' })
    await db.execute(sql`update nutrition_target set created_at = now() - interval '3 days' where client_id = ${a.clientId}`)
    const found = await read()
    expect(found.filled.calories).toEqual({ done: 1, of: 3 })
    expect(found.areas.calories).toEqual({ done: 1, of: 3 })
  })
  it('gli obiettivi delle abitudini contano da quando sono stati dati', async () => {
    await a.coach.ok('PATCH', `/api/v1/clients/${a.clientId}`, { habits: { steps: 8000, sleep: null, water: null } })
    expect((await read()).areas.habits).toBeUndefined()
  })
  it('l\'elenco dice le stesse cose, e il cliente non lo vede', async () => {
    const [row] = await a.coach.ok('GET', '/api/v1/adherence')
    const one = await read()
    expect(row).toMatchObject({ id: a.clientId, score: one.score, areas: one.areas })
    expect(row.weeks).toBeUndefined()
    expect((await a.trainee.call('GET', '/api/v1/adherence')).status).toBe(403)
    expect((await a.trainee.call('GET', '/api/v1/client/state')).text).not.toMatch(/weeklyWorkouts|adherence/)
  })
})
