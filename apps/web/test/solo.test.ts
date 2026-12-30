import { addedBlock, freeSnapshot, newId } from '@buildup/shared'
import type { Exercise, SyncOperation } from '@buildup/shared'
import { sql } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createDatabase } from '../server/db/client.ts'
import { content, createCoach, createTeam, Person, setOperation, startOperation, sync } from './helpers.ts'
import type { Team } from './helpers.ts'
import { TEST_URL } from './server.ts'

const db = createDatabase(TEST_URL)
afterAll(() => db.pool.end())
const calf: Exercise = { id: 'mio-calf', name: 'Calf a una gamba', measure: 'reps', loaded: true, step: '2.5', muscle: 'polpacci' }
const bench: Exercise = { id: 'base-panca-piana-con-bilanciere', name: 'Panca piana con bilanciere', measure: 'reps', loaded: true, step: '2.5' }
const machine: Exercise = { id: 'base-chest-press', name: 'Chest press', measure: 'reps', loaded: true, step: '5' }
const op = (kind: string, entityId: string, payload: unknown): SyncOperation => ({ kind, opId: newId(), entityId, createdAt: Date.now(), payload } as SyncOperation)
const statuses = (reply: any) => reply.results.map((r: any) => r.outcome.status)
const plan = (name = 'La mia scheda') => ({ ...content(name), exercises: [bench, machine] })
const createSolo = async (name: string) => {
  const person = await Person.create(name)
  await person.ok('POST', '/api/v1/solo', {})
  return person
}

describe('fuori scheda, con un coach', () => {
  let team: Team
  beforeAll(async () => { team = await createTeam('Livia') })
  const session = async (id: string) => (await team.coach.ok('GET', `/api/v1/clients/${team.clientId}`)).sessions.find((s: any) => s.id === id)

  it('serie ed esercizi in più arrivano al coach una volta sola, e la scheda non cambia', async () => {
    const id = newId()
    const block = addedBlock(calf)
    const operations = [startOperation(team, id), op('session.sets', id, { slotId: 'A1a', sets: 5 }), op('session.add', id, { block, exercise: calf }), setOperation(id, 4)]
    expect(statuses(await sync(team.trainee, operations))).toEqual(Array(4).fill('applied'))
    await sync(team.trainee, operations)
    const slots = (await session(id)).snapshot.day.blocks.flatMap((b: any) => b.slots)
    expect(slots).toHaveLength(2)
    expect(slots[0]).toMatchObject({ sets: 5, planned: 4 })
    expect(slots[1]).toMatchObject({ exerciseId: 'mio-calf', added: true })
    // Con una quinta serie registrata non si torna a quattro.
    await sync(team.trainee, [op('session.sets', id, { slotId: 'A1a', sets: 4 }), op('session.remove', id, { slotId: 'A1a' }), op('session.remove', id, { slotId: block.slots[0]!.id })])
    const after = (await session(id)).snapshot.day.blocks.flatMap((b: any) => b.slots)
    expect(after.map((s: any) => [s.id, s.sets])).toEqual([['A1a', 5]])
    expect((await team.trainee.ok('GET', '/api/v1/client/state')).program.content.days[0].blocks[0].slots[0].sets).toBe(4)
  })

  it('un allenamento libero si salva anche se il coach ha appena tolto il permesso', async () => {
    await team.coach.ok('PATCH', `/api/v1/clients/${team.clientId}`, { freeWorkouts: false })
    expect((await team.trainee.ok('GET', '/api/v1/client/state')).freeWorkouts).toBe(false)
    const id = newId()
    const snapshot = freeSnapshot('Allenamento libero', [calf])
    const slotId = snapshot.day.blocks[0]!.slots[0]!.id
    const set = setOperation(id, 0) as any
    Object.assign(set.payload, { slotId, exerciseId: 'mio-calf' })
    expect(statuses(await sync(team.trainee, [op('session.start', id, { programVersionId: id, startedAt: Date.now(), snapshot }), set]))).toEqual(['applied', 'applied'])
    expect(await session(id)).toMatchObject({ programVersionId: id, snapshot: { day: { name: 'Allenamento libero' } }, sets: [{ exerciseId: 'mio-calf' }] })
  })

  it('una versione di scheda altrui resta sconosciuta, e chi ha un coach non si scrive la scheda', async () => {
    const other = await createTeam('Oreste')
    const stolen = startOperation({ program: other.program })
    expect((await sync(team.trainee, [stolen])).results[0].outcome).toEqual({ status: 'rejected', reason: 'unknown_program' })
    expect(statuses(await sync(team.trainee, [op('program.put', newId(), { programId: newId(), content: plan() })]))).toEqual(['rejected'])
    expect(statuses(await sync(team.trainee, [op('program.remove', team.programId, {})]))).toEqual(['rejected'])
    expect((await team.trainee.ok('GET', '/api/v1/client/state')).program.programId).toBe(team.programId)
  })
})

describe('senza coach', () => {
  it('scrive schede, si allena e le ritrova su un altro telefono', async () => {
    const person = await createSolo('Nora')
    expect((await person.ok('GET', '/api/v1/me')).client).toMatchObject({ name: 'Nora', solo: true })
    const [programId, versionId, second] = [newId(), newId(), newId()]
    const session = newId()
    const day = plan().days[0]!
    const operations = [
      op('program.put', versionId, { programId, content: plan() }), op('program.put', second, { programId, content: plan('Rivista') }),
      op('session.start', session, { programVersionId: versionId, startedAt: Date.now(), snapshot: { day, exercises: [bench, machine] } }), setOperation(session, 0),
    ]
    expect(statuses(await sync(person, operations))).toEqual(Array(4).fill('applied'))
    await sync(person, operations)
    const state = await person.ok('GET', '/api/v1/client/state')
    expect(state).toMatchObject({ solo: true, coach: '', program: { id: second, number: 2, content: { name: 'Rivista' } } })
    expect(state.programs).toHaveLength(1)
    expect(state.sessions[0].sets).toHaveLength(1)
    // Tolta la scheda, l'allenamento resta.
    await sync(person, [op('program.remove', programId, {})])
    const after = await person.ok('GET', '/api/v1/client/state')
    expect([after.program, after.programs, after.sessions.length]).toEqual([null, [], 1])
  })

  it('due persone non si vedono e non si toccano', async () => {
    const [a, b] = [await createSolo('Ada'), await createSolo('Bea')]
    const [programId, versionId] = [newId(), newId()]
    await sync(a, [op('program.put', versionId, { programId, content: plan('Segreta') })])
    expect(statuses(await sync(b, [op('program.put', newId(), { programId, content: plan('Rubata') })]))).toEqual(['rejected'])
    await sync(b, [op('program.remove', programId, {})])
    expect(JSON.stringify(await b.ok('GET', '/api/v1/client/state'))).not.toContain('Segreta')
    expect((await a.ok('GET', '/api/v1/client/state')).program.content.name).toBe('Segreta')
  })

  it('non apre il pannello, non accetta inviti e un coach non diventa uno che si allena da solo', async () => {
    const person = await createSolo('Ivo')
    for (const path of ['today', 'clients', 'programs', 'leads']) expect((await person.call('GET', `/api/v1/${path}`)).status).toBe(403)
    const team = await createTeam('Pia')
    const { id } = await team.coach.ok('POST', '/api/v1/clients', { name: 'Nuovo' })
    const { code } = await team.coach.ok('POST', `/api/v1/clients/${id}/invite`)
    expect(await person.call('POST', '/api/v1/invites/accept', { code })).toMatchObject({ status: 409, body: { statusMessage: 'solo_account' } })
    const coach = await createCoach('Rita')
    expect((await coach.call('POST', '/api/v1/solo', {})).status).toBe(409)
    expect((await person.ok('POST', '/api/v1/solo', {})).id).toBe((await person.ok('GET', '/api/v1/me')).client.id)
  })

  it('eliminando l\'account non resta nulla', async () => {
    const person = await createSolo('Ugo')
    await sync(person, [op('program.put', newId(), { programId: newId(), content: plan() })])
    const { client } = await person.ok('GET', '/api/v1/me')
    const [{ org }] = (await db.execute<{ org: string }>(sql`select organization_id as org from client where id = ${client.id}`)).rows as [{ org: string }]
    await person.ok('DELETE', '/api/v1/account', { password: 'una-password-lunga' })
    expect((await db.execute(sql`select 1 from organization where id = ${org} union all select 1 from program where organization_id = ${org}`)).rows).toEqual([])
  })
})
