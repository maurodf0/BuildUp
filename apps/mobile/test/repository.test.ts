import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { freeSnapshot, newId, stepKey, syncOperationSchema } from '@buildup/shared'
import { beforeEach, describe, expect, it } from 'vitest'
import { serialized } from '../app/db/driver'
import { createRepository } from '../app/db/repository'
import type { Repository } from '../app/db/repository'
import { sampleProgram, seedSample } from '../app/db/sample'
import { migrate } from '../app/db/schema'
import { openNode } from './node-driver'
import type { TestDriver } from './node-driver'

const NOW = Date.UTC(2026, 11, 25, 17)
let driver: TestDriver
let repo: Repository

async function boot(path?: string) {
  driver = openNode(path)
  await migrate(driver)
  await seedSample(driver, NOW)
  repo = createRepository(serialized(driver))
}
const start = async () => {
  const today = await repo.today()
  return repo.startSession(today!.programVersionId, today!.content, today!.day.id, NOW)
}
const set = (setIndex: number, over = {}) =>
  ({ id: newId(), slotId: 's1a', exerciseId: 'panca-piana', setIndex, weightKg: '62.5', amount: 8, performedAt: NOW + setIndex, ...over })
const next = { slotId: 's1a', timer: null }

beforeEach(() => boot())

describe('database locale', () => {
  it('migrazioni e dati di esempio si applicano una sola volta', async () => {
    await migrate(driver)
    await seedSample(driver, NOW)
    expect(await driver.query('SELECT version FROM schema_migration')).toEqual([{ version: 1 }, { version: 2 }, { version: 3 }])
    expect(await driver.query('SELECT count(*) AS n FROM workout_session')).toEqual([{ n: 6 }])
  })

  it('propone il giorno successivo all\'ultimo concluso', async () => {
    expect((await repo.today())!.day.id).toBe('spinta')
    const id = await start()
    await repo.logSet(id, set(0), next)
    await repo.finish(id, 'completed', NOW + 1000)
    expect((await repo.today())!.day.id).toBe('trazione')
  })

  it('un allenamento scartato non fa avanzare la sequenza', async () => {
    await repo.finish(await start(), 'discarded', NOW + 1000)
    expect(await repo.today())!.toMatchObject({ day: { id: 'spinta' }, active: null })
  })

  it('ammette una sola sessione aperta', async () => {
    await start()
    await expect(start()).rejects.toThrow()
  })

  it('riapre il file e ritrova serie, posizione, bozza, nota, sostituzione e timer', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'buildup-')), 'db.sqlite')
    await boot(path)
    const id = await start()
    for (let i = 0; i < 4; i++) await repo.logSet(id, set(i), { slotId: 's2a', timer: { sessionId: id, endsAt: NOW + 90_000, durationSeconds: 150 } })
    await repo.saveDraft(id, 's2a', 0, { weight: '22,', amount: '9' })
    await repo.saveNote(id, 's1a', 'Spalla un po\' rigida', NOW)
    await repo.substitute(id, 's4a', 'tricipiti-cavo', NOW)
    driver.close()

    await boot(path)
    const session = (await repo.session((await repo.today())!.active!.id))!
    expect(session.sets.map(s => [s.setIndex, s.weightKg])).toEqual([[0, '62.5'], [1, '62.5'], [2, '62.5'], [3, '62.5']])
    expect(session).toMatchObject({
      currentSlotId: 's2a',
      drafts: { [stepKey('s2a', 0)]: { weight: '22,', amount: '9' } },
      slots: { s1a: { note: 'Spalla un po\' rigida', substituteId: null }, s4a: { note: '', substituteId: 'tricipiti-cavo' } },
      timer: { endsAt: NOW + 90_000, durationSeconds: 150 },
    })
  })

  it('una scrittura fallita non lascia nulla a metà', async () => {
    const id = await start()
    const pending = (await repo.counts()).pending
    driver.failNext = 'before'
    await expect(repo.logSet(id, set(0), { slotId: 's2a', timer: { sessionId: id, endsAt: 1, durationSeconds: 1 } })).rejects.toThrow('disco pieno')
    expect(await repo.session(id)).toMatchObject({ sets: [], currentSlotId: 's1a', timer: null })
    expect((await repo.counts()).pending).toBe(pending)
  })

  it('non accetta due serie nello stesso posto, ma ne permette una nuova dopo l\'eliminazione', async () => {
    const id = await start()
    await repo.logSet(id, set(0), next)
    await expect(repo.logSet(id, set(0), next)).rejects.toThrow()
    const [first] = (await repo.session(id))!.sets
    await repo.deleteSet(id, first!, NOW)
    await repo.logSet(id, set(0, { weightKg: '60' }), next)
    expect((await repo.session(id))!.sets.map(s => s.weightKg)).toEqual(['60'])
    expect(await driver.query('SELECT count(*) AS n FROM set_log WHERE session_id = ?', [id])).toEqual([{ n: 2 }])
  })

  it('accoda ogni operazione, valida e con la revisione di partenza', async () => {
    const id = await start()
    await repo.logSet(id, set(0), next)
    const [logged] = (await repo.session(id))!.sets
    await repo.editSet(id, { ...logged!, weightKg: '65' }, NOW)
    const [edited] = (await repo.session(id))!.sets
    expect(edited).toMatchObject({ weightKg: '65', rev: 2 })
    await repo.deleteSet(id, edited!, NOW)
    const rows = await driver.query<{ operation: string }>('SELECT operation FROM outbox ORDER BY seq')
    const ops = rows.map(r => syncOperationSchema.parse(JSON.parse(r.operation)))
    expect(ops.map(o => [o.kind, 'baseRev' in o ? o.baseRev : null])).toEqual([['session.start', null], ['set.put', 0], ['set.put', 1], ['set.delete', 2]])
    expect(new Set(ops.map(o => o.opId)).size).toBe(4)
  })

  it('una nuova versione della scheda non tocca la sessione in corso né lo storico', async () => {
    const id = await start()
    const changed = structuredClone(sampleProgram)
    changed.days[0]!.blocks[0]!.slots[0]!.sets = 9
    await driver.transaction([{ sql: 'INSERT INTO program_version VALUES (?, ?, 2, ?, ?)', params: [newId(), 'p', JSON.stringify(changed), NOW] }])
    expect((await repo.session(id))!.snapshot.day.blocks[0]!.slots[0]!.sets).toBe(4)
    expect((await repo.today())!.content.days[0]!.blocks[0]!.slots[0]!.sets).toBe(9)
    expect((await repo.today())!.last!.snapshot.day.id).toBe('gambe')
  })

  it('lo storico parte dalla sessione più recente ed esclude quella in corso', async () => {
    const id = await start()
    await repo.logSet(id, set(0, { weightKg: '99' }), next)
    const past = await repo.history('panca-piana', NOW, 5)
    expect(past.map(p => p.sets[0]!.weightKg)).toEqual(['60', '57.5'])
    expect(past[0]!.sets).toHaveLength(4)
    expect(await repo.history('panca-piana', NOW, 1)).toHaveLength(1)
  })

  it('serializza le scritture contemporanee', async () => {
    const id = await start()
    await Promise.all([0, 1, 2, 3].map(i => repo.logSet(id, set(i), next)))
    expect((await repo.session(id))!.sets).toHaveLength(4)
  })
})

describe('fuori scheda', () => {
  const extra = { id: 'mio-1', name: 'Calf a una gamba', measure: 'reps' as const, loaded: true, step: '2.5', muscle: 'polpacci' }
  const operations = async () => (await repo.nextOperations(100)).map(o => syncOperationSchema.parse(o.operation).kind)

  it('una serie e un esercizio in più entrano solo in questo allenamento, e sopravvivono alla chiusura', async () => {
    const path = join(mkdtempSync(join(tmpdir(), 'buildup-')), 'db.sqlite')
    await boot(path)
    const id = await start()
    await repo.changeSets(id, 's1a', 5, NOW)
    await repo.addExercises(id, [extra], NOW)
    driver.close()
    await boot(path)
    const session = (await repo.session(id))!
    const slots = session.snapshot.day.blocks.flatMap(b => b.slots)
    expect(slots[0]).toMatchObject({ sets: 5, planned: 4 })
    expect(slots.at(-1)).toMatchObject({ exerciseId: 'mio-1', added: true })
    expect(session.currentSlotId).toBe(slots.at(-1)!.id)
    expect((await repo.today())!.content.exercises.some(e => e.id === 'mio-1')).toBe(true)
    expect(await operations()).toEqual(['session.start', 'session.sets', 'session.add'])
    await repo.finish(id, 'completed', NOW + 1)
    // La volta dopo la scheda è quella di prima.
    expect(sampleProgram.days[0]!.blocks[0]!.slots[0]!.sets).toBe(4)
    expect((await repo.knownExercises()).map(e => e.id)).toContain('mio-1')
  })

  it('l\'esercizio aggiunto per sbaglio si toglie, quello della scheda no', async () => {
    const id = await start()
    await repo.addExercises(id, [extra], NOW)
    const added = (await repo.session(id))!.currentSlotId
    await repo.removeSlot(id, added, NOW)
    await repo.removeSlot(id, 's1a', NOW)
    const session = (await repo.session(id))!
    expect(session.snapshot.day.blocks.flatMap(b => b.slots).map(s => s.id)).not.toContain(added)
    expect(session.currentSlotId).toBe('s6a')
    expect(await operations()).toEqual(['session.start', 'session.add', 'session.remove'])
  })

  it('un allenamento libero si registra e non sposta la sequenza della scheda', async () => {
    const id = await repo.startFree(freeSnapshot('Allenamento libero', [extra]), NOW)
    expect(await repo.today()).toMatchObject({ active: { id }, day: { name: 'Allenamento libero' } })
    const session = (await repo.session(id))!
    expect(session.free).toBe(true)
    await repo.logSet(id, set(0, { slotId: session.currentSlotId, exerciseId: 'mio-1' }), { slotId: session.currentSlotId, timer: null })
    await repo.finish(id, 'completed', NOW + 1000)
    const today = (await repo.today())!
    expect(today.day.id).toBe('spinta')
    expect(today.last!.id).toBe(id)
    expect((await repo.history('mio-1', NOW + 5000, 1))[0]!.sets).toHaveLength(1)
    expect((await repo.lifts()).find(l => l.exerciseId === 'mio-1')!.name).toBe('Calf a una gamba')
  })

  it('senza scheda c\'è solo l\'allenamento libero, mai preso per una scheda', async () => {
    await repo.wipe()
    expect(await repo.today()).toBeNull()
    const id = await repo.startFree(freeSnapshot('Allenamento libero', [extra]), NOW)
    expect(await repo.today()).toMatchObject({ programVersionId: null, active: { id } })
    await repo.finish(id, 'discarded', NOW + 1)
    expect(await repo.today()).toBeNull()
  })

  it('le schede scritte dal telefono: l\'ultima salvata è in uso, quella tolta non torna', async () => {
    await repo.wipe()
    const [a, b] = [newId(), newId()]
    await repo.saveProgram(a, sampleProgram, NOW)
    await repo.saveProgram(b, { ...sampleProgram, name: 'Seconda' }, NOW - 5000)
    expect((await repo.programs()).map(p => p.programId)).toEqual([b, a])
    expect((await repo.today())!.content.name).toBe('Seconda')
    await repo.saveProgram(a, { ...sampleProgram, name: 'Prima, rivista' }, NOW)
    expect((await repo.programs()).map(p => p.content.name)).toEqual(['Prima, rivista', 'Seconda'])
    await repo.removeProgram(a, NOW)
    expect((await repo.today())!.content.name).toBe('Seconda')
    expect((await operations()).at(-1)).toBe('program.remove')
  })
})

describe('blocchi a tempo', () => {
  /** Il primo blocco dell'allenamento di prova diventa un amrap. */
  async function timed() {
    const id = await start()
    const { snapshot } = (await repo.session(id))!
    snapshot.day.blocks[0]!.timer = { kind: 'amrap', seconds: 600 }
    await driver.transaction([{ sql: 'UPDATE workout_session SET snapshot = ? WHERE id = ?', params: [JSON.stringify(snapshot), id] }])
    return { id, blockId: snapshot.day.blocks[0]!.id }
  }
  it('la partenza resta dopo la chiusura e sparisce concludendo', async () => {
    const { id, blockId } = await timed()
    const run = { sessionId: id, blockId, startedAt: NOW, pausedAt: null }
    await repo.setCircuit(run)
    expect((await createRepository(serialized(driver)).session(id))!.circuit).toEqual(run)
    await repo.finish(id, 'completed', NOW + 1)
    expect((await repo.session(id))!.circuit).toBeNull()
    expect(await repo.meta('circuit')).toBe('')
  })
  it('un giro si scrive intero o per niente, e ripeterlo non lo raddoppia', async () => {
    const { id, blockId } = await timed()
    const run = { sessionId: id, blockId, startedAt: NOW, pausedAt: null }
    const round = () => [set(0), set(1)]
    await repo.logRounds(id, round(), { s1a: 2 }, NOW, { slotId: 's1a', run })
    await repo.logRounds(id, round(), { s1a: 2 }, NOW, { slotId: 's1a', run })
    const saved = (await repo.session(id))!
    expect(saved.sets.map(s => s.setIndex)).toEqual([0, 1])
    const sent = (await repo.nextOperations(100)).map(o => syncOperationSchema.parse(o.operation).kind)
    expect(sent.filter(k => k === 'set.put')).toHaveLength(2)
    const twice = set(2)
    await expect(repo.logRounds(id, [twice, { ...set(3), id: twice.id }], { s1a: 4 }, NOW, { slotId: 's1a', run: null })).rejects.toThrow()
    const after = (await repo.session(id))!
    expect([after.sets.length, after.circuit]).toEqual([2, run])
  })
})
