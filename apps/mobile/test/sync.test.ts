import { newId } from '@buildup/shared'
import type { Pain, SyncOperation, SyncOutcome } from '@buildup/shared'
import { beforeEach, describe, expect, it } from 'vitest'
import { serialized } from '../app/db/driver'
import type { RemoteState } from '../app/db/remote'
import { createRepository } from '../app/db/repository'
import type { Repository } from '../app/db/repository'
import { sampleProgram } from '../app/db/sample'
import { migrate } from '../app/db/schema'
import { ApiError, backoff, synchronize } from '../app/db/sync'
import type { Api } from '../app/db/sync'
import { openNode } from './node-driver'

const NOW = Date.UTC(2026, 11, 25, 17)
const program = { id: newId(), programId: newId(), number: 1, content: sampleProgram, publishedAt: NOW - 1000 }

/** Server minimo con le stesse regole di quello vero: idempotenza e revisioni. La prova con quello vero è in e2e/connected.spec.ts. */
class Server implements Api {
  outcomes = new Map<string, SyncOutcome>()
  sessions = new Map<string, RemoteState['sessions'][number]>()
  pains: Pain[] = []
  applied = 0
  lose = 0
  down = false
  async call<T>(_: string, path: string, body?: unknown): Promise<T> {
    if (this.down) throw new ApiError(0, 'network')
    if (path.endsWith('/state')) {
      return structuredClone({ coach: 'Marta', program, sessions: [...this.sessions.values()], checks: [], measurements: [], activities: [], nutrition: null, consents: [], photosAvailable: false }) as T
    }
    const results = (body as { operations: SyncOperation[] }).operations.map((op) => {
      const outcome = this.outcomes.get(op.opId) ?? this.apply(op)
      this.outcomes.set(op.opId, outcome)
      return { opId: op.opId, outcome }
    })
    if (this.lose-- > 0) throw new ApiError(0, 'network')
    return { results } as T
  }

  private apply(op: SyncOperation): SyncOutcome {
    this.applied++
    if (op.kind === 'session.start') {
      this.sessions.set(op.entityId, { id: op.entityId, dayId: op.payload.snapshot.day.id, programVersionId: op.payload.programVersionId, snapshot: op.payload.snapshot, startedAt: op.payload.startedAt, endedAt: null, status: 'active', slots: {}, sets: [] })
      return { status: 'applied' }
    }
    if (op.kind === 'set.put') {
      const session = this.sessions.get(op.payload.sessionId)
      if (!session) return { status: 'rejected', reason: 'unknown_session' }
      const current = session.sets.find(s => s.id === op.entityId)
      if (!current) {
        const { sessionId: _, ...values } = op.payload
        session.sets.push({ id: op.entityId, ...values, rev: 1, rir: null, extra: [] })
        return { status: 'applied', rev: 1 }
      }
      if (current.rev !== op.baseRev) return { status: 'conflict', current: { weightKg: current.weightKg, amount: current.amount, rev: current.rev, deleted: false } }
      Object.assign(current, { weightKg: op.payload.weightKg, amount: op.payload.amount, rev: current.rev + 1 })
      return { status: 'applied', rev: current.rev }
    }
    if (op.kind === 'set.detail') {
      const set = this.sessions.get(op.payload.sessionId)?.sets.find(s => s.id === op.entityId)
      if (!set) return { status: 'rejected', reason: 'unknown_set' }
      Object.assign(set, { rir: op.payload.rir, extra: op.payload.extra })
    }
    if (op.kind === 'pain.put') this.pains.push(op.payload)
    if (op.kind === 'session.finish') Object.assign(this.sessions.get(op.entityId)!, { status: op.payload.status, endedAt: op.payload.endedAt })
    return { status: 'applied' }
  }
}

let server: Server
let repo: Repository
let now: number
async function phone() {
  const driver = openNode()
  await migrate(driver)
  return createRepository(serialized(driver))
}
const run = (r = repo, force = false) => synchronize(r, server, { now: () => now, force })
async function log(r: Repository, sessionId: string, setIndex: number, over = {}) {
  const set = { id: newId(), slotId: 's1a', exerciseId: 'panca-piana', setIndex, weightKg: '60', amount: 8, performedAt: NOW + setIndex, ...over }
  await r.logSet(sessionId, set, { slotId: 's1a', timer: null })
  return set.id
}
const begin = (r = repo) => r.startSession(program.id, sampleProgram, 'spinta', NOW)
beforeEach(async () => {
  server = new Server()
  repo = await phone()
  now = NOW
  await run()
})

describe('sincronizzazione del telefono', () => {
  it('scarica la scheda al primo accesso', async () => {
    expect((await repo.today())!.day.id).toBe('spinta')
  })

  it('accettazione 2: rete assente, poi risposte perse: ogni serie arriva una volta sola', async () => {
    server.down = true
    const id = await begin()
    for (let i = 0; i < 20; i++) await log(repo, id, i, { slotId: `x${i}` })
    expect(await run()).toBe('waiting')
    expect((await repo.counts()).pending).toBe(21)
    server.down = false
    server.lose = 3
    for (let i = 0; i < 3; i++) expect(await run(repo, true)).toBe('waiting')
    expect((await repo.counts()).pending).toBe(21)
    expect(await run(repo, true)).toBe('synced')
    expect((await repo.counts()).pending).toBe(0)
    expect(server.sessions.get(id)!.sets).toHaveLength(20)
    expect(server.applied).toBe(21)
  })

  it('riprova a distanze crescenti', async () => {
    await begin()
    server.down = true
    await run()
    server.down = false
    expect(await run()).toBe('waiting')
    now += 3000
    expect(await run()).toBe('synced')
    expect([0, 1, 5, 30].map(n => backoff(n, 0.5))).toEqual([2000, 4000, 64_000, 900_000])
  })

  it('i tentativi falliti senza rete non allungano l\'attesa quando la rete torna', async () => {
    await begin()
    server.down = true
    for (let i = 0; i < 12; i++) {
      now += 20 * 60_000
      await run()
    }
    // Torna la rete, ma la prima risposta si perde.
    server.down = false
    server.lose = 1
    expect(await run(repo, true)).toBe('waiting')
    now += 3000
    expect(await run()).toBe('synced')
  })

  it('più di un lotto resta in ordine', async () => {
    const id = await begin()
    for (let i = 0; i < 120; i++) await log(repo, id, i)
    expect(await run()).toBe('synced')
    expect(server.sessions.get(id)!.sets.map(s => s.setIndex)).toEqual(Array.from({ length: 120 }, (_, i) => i))
  })

  it('una serie registrata durante lo scaricamento non viene toccata', async () => {
    const id = await begin()
    await log(repo, id, 0)
    await run()
    const call = server.call.bind(server)
    server.call = async (method, path, body) => {
      const reply = await call(method, path, body)
      if (path.endsWith('/state')) await log(repo, id, 1, { weightKg: '77.5' })
      return reply as never
    }
    await run()
    expect((await repo.session(id))!.sets.map(s => s.weightKg)).toEqual(['60', '77.5'])
    expect((await repo.counts()).pending).toBe(1)
  })

  it('un secondo telefono riceve lo storico e la sessione in corso', async () => {
    const id = await begin()
    await log(repo, id, 0)
    await run()
    const other = await phone()
    await run(other)
    expect((await other.today())!.active).toMatchObject({ id, done: { s1a: 1 } })
  })

  it.each(['mine', 'theirs'] as const)('conflitto fra due telefoni, si tiene %s', async (keep) => {
    const id = await begin()
    const setId = await log(repo, id, 0)
    await run()
    const other = await phone()
    await run(other)
    const edit = async (r: Repository, weightKg: string) => r.editSet(id, { ...(await r.session(id))!.sets[0]!, weightKg }, now)
    await edit(other, '65')
    await run(other)
    await edit(repo, '62.5')
    await edit(repo, '70')
    await run()
    expect(await repo.counts()).toEqual({ pending: 0, conflicts: 1, rejected: 0 })
    // Nemmeno una correzione fatta dopo, a conflitto aperto, può passare di nascosto.
    expect(server.sessions.get(id)!.sets[0]!.weightKg).toBe('65')
    await edit(repo, '71')
    await edit(repo, '70')
    // Finché il cliente non sceglie resta il suo valore, e un altro scaricamento non lo cambia.
    await run()
    expect((await repo.session(id))!.sets[0]!.weightKg).toBe('70')
    const [conflict] = await repo.conflicts()
    expect(conflict).toMatchObject({ set: { id: setId, weightKg: '70' }, theirs: { weightKg: '65', rev: 2 }, exerciseName: 'Panca piana con bilanciere' })
    await repo.resolveConflict(conflict!, keep, now)
    expect(await run()).toBe('synced')
    expect(await repo.counts()).toEqual({ pending: 0, conflicts: 0, rejected: 0 })
    const expected = keep === 'mine' ? '70' : '65'
    expect((await repo.session(id))!.sets[0]!.weightKg).toBe(expected)
    expect(server.sessions.get(id)!.sets[0]!.weightKg).toBe(expected)
  })

  it('sforzo, mini-serie e fastidi: scritti offline, inviati una volta, ritrovati sull\'altro telefono', async () => {
    const id = await begin()
    server.down = true
    await log(repo, id, 0)
    const read = async (r: Repository) => (await r.session(id))!.sets[0]!
    await repo.saveDetail(id, await read(repo), { rir: null, extra: [{ weightKg: '47.5', amount: 8 }] }, now, { slotId: 's1a', timer: { sessionId: id, endsAt: NOW + 90_000, durationSeconds: 90 } })
    await repo.saveDetail(id, await read(repo), { rir: 1, extra: (await read(repo)).extra! }, now)
    await repo.reportPain({ sessionId: id, exerciseId: 'panca-piana', exerciseName: 'Panca piana', area: 'shoulder', level: 2, note: '', at: NOW })
    await run()
    expect(await read(repo)).toMatchObject({ rir: 1, rev: 1, extra: [{ weightKg: '47.5', amount: 8 }] })
    expect((await repo.session(id))!.timer).toMatchObject({ durationSeconds: 90 })
    expect(await repo.painsIn(id)).toHaveLength(1)
    server.down = false
    server.lose = 1
    await run(repo, true)
    await run(repo, true)
    // Inizio, serie, due dettagli e fastidio: cinque operazioni, applicate una volta sola.
    expect(server.applied).toBe(5)
    expect(server.pains).toHaveLength(1)
    const other = await phone()
    await run(other)
    expect(await read(other)).toMatchObject({ rir: 1, extra: [{ weightKg: '47.5', amount: 8 }] })
    // Un dettaglio cambiato altrove arriva anche se la revisione della serie è la stessa.
    await other.saveDetail(id, await read(other), { rir: 3, extra: [] }, now)
    await run(other)
    await run()
    expect(await read(repo)).toMatchObject({ rir: 3, rev: 1 })
    expect((await read(repo)).extra).toBeUndefined()
  })

  it('un conflitto aperto non perde lo sforzo segnato nel frattempo', async () => {
    const id = await begin()
    await log(repo, id, 0)
    await run()
    const other = await phone()
    await run(other)
    const first = async (r: Repository) => (await r.session(id))!.sets[0]!
    await other.editSet(id, { ...await first(other), weightKg: '65' }, now)
    await run(other)
    await repo.editSet(id, { ...await first(repo), weightKg: '70' }, now)
    await run()
    await repo.saveDetail(id, await first(repo), { rir: 0, extra: [] }, now)
    await run()
    expect(server.sessions.get(id)!.sets[0]!.rir).toBeNull()
    await repo.resolveConflict((await repo.conflicts())[0]!, 'theirs', now)
    await run()
    expect(server.sessions.get(id)!.sets[0]).toMatchObject({ weightKg: '65', rir: 0 })
  })

  it('ciò che il server rifiuta resta sul telefono e si può riprovare', async () => {
    const id = await begin()
    await run()
    const saved = server.sessions.get(id)!
    server.sessions.clear()
    await log(repo, id, 0)
    await run()
    expect(await repo.counts()).toEqual({ pending: 0, conflicts: 0, rejected: 1 })
    expect((await repo.session(id))!.sets).toHaveLength(1)
    server.sessions.set(id, saved)
    server.outcomes.clear()
    await repo.retryRejected()
    expect(await run()).toBe('synced')
    expect(server.sessions.get(id)!.sets).toHaveLength(1)
  })

  it('una nuova scheda non cambia la sessione in corso', async () => {
    const id = await begin()
    await run()
    const content = structuredClone(sampleProgram)
    content.days[0]!.blocks[0]!.slots[0]!.sets = 9
    const call = server.call.bind(server)
    server.call = async (method, path, body) => {
      const reply = await call(method, path, body)
      return (path.endsWith('/state') ? { ...reply as object, program: { ...program, id: newId(), number: 2, content, publishedAt: NOW } } : reply) as never
    }
    await run()
    expect((await repo.today())!.content.days[0]!.blocks[0]!.slots[0]!.sets).toBe(9)
    expect((await repo.session(id))!.snapshot.day.blocks[0]!.slots[0]!.sets).toBe(4)
  })

  it('record: conta la prima volta in cui è stato raggiunto', async () => {
    for (const [i, weightKg] of ['60', '65', '65'].entries()) {
      const id = await repo.startSession(program.id, sampleProgram, 'spinta', NOW + i * 1000)
      await log(repo, id, 0, { weightKg })
      await repo.finish(id, 'completed', NOW + i * 1000 + 500)
    }
    expect(await repo.lifts()).toMatchObject([{ exerciseId: 'panca-piana', points: [{ value: 60 }, { value: 65 }, { value: 65 }], best: { weightKg: '65' }, bestAt: NOW + 1000 }])
  })

  it('uscendo non resta nulla', async () => {
    await begin()
    await repo.wipe()
    expect(await repo.today()).toBeNull()
    expect((await repo.counts()).pending).toBe(0)
  })
})
