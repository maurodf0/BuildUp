import { describe, expect, it } from 'vitest'
import { applyScheme, circuitAt, circuitPhases, circuitSets, estimateMinutes, higherEstimate, mergeTemplate, missingMaxes, parseLoad, parseQuickAdd, percentLoad, programDraftSchema, proposeLoads, resolveLoads, SCHEMES, suggestAttempt, suggestSet, testPatch, testResults, volumeAgainst, withCircuit, withSets } from '../src/index.ts'
import type { Block, Day, LoggedSet, Slot } from '../src/index.ts'

const slot = (id: string, exerciseId: string, over: Partial<Slot> = {}): Slot => ({ id, exerciseId, sets: 3, target: { min: 5, max: 5 }, alternatives: [], ...over })
const block = (id: string, ...slots: Slot[]): Block => ({ id, restSeconds: 90, slots })
const day = (id: string, week: number, ...blocks: Block[]): Day => ({ id, name: id, week, estimatedMinutes: 1, blocks })
const log = (slotId: string, setIndex: number, weightKg: string | null, amount: number, rir: number | null = null): LoggedSet => ({ id: `${slotId}${setIndex}`, slotId, exerciseId: 'squat', setIndex, weightKg, amount, performedAt: setIndex, rev: 1, rir })
const maxOf = (id: string) => ({ squat: '120', panca: '82.5' })[id]
const stepOf = () => '2.5'

describe('percentuali del massimale', () => {
  it('arrotonda a ciò che si può caricare, mai a zero', () => {
    expect(percentLoad(80, '120', '2.5')).toBe('95')
    expect(percentLoad(77.5, '82.5', '2.5')).toBe('65')
    expect(percentLoad(72.5, '101', '5')).toBe('75')
    expect(percentLoad(20, '5', '2.5')).toBe('2.5')
  })
  it('scrive i chili solo dove c\'è una percentuale, e li toglie se manca il massimale', () => {
    const days = [day('a', 1, block('b', slot('1', 'squat', { percent: 80 }), slot('2', 'curl', { percent: 70, load: '99' }), slot('3', 'panca', { load: '60' })))]
    const [one, two, three] = resolveLoads(days, maxOf, stepOf)[0]!.blocks[0]!.slots
    expect([one!.load, two!.load, three!.load]).toEqual(['95', undefined, '60'])
    expect(missingMaxes(days, maxOf)).toEqual(['curl'])
    expect(days[0]!.blocks[0]!.slots[1]!.load).toBe('99')
  })
  it('legge percentuali e chili nella stessa cella', () => {
    expect(parseLoad('80%')).toEqual({ percent: 80, load: undefined })
    expect(parseLoad(' 77,5 % ')).toEqual({ percent: 77.5, load: undefined })
    expect(parseLoad('62,5')).toEqual({ load: '62.5', percent: undefined })
    expect(parseLoad('')).toEqual({ load: undefined, percent: undefined })
    expect([parseLoad('150%'), parseLoad('10%'), parseLoad('77,3%'), parseLoad('ciao')]).toEqual([null, null, null, null])
    expect(parseQuickAdd('squat 4x5 80%')).toEqual({ query: 'squat', patch: { sets: 4, target: { min: 5, max: 5 }, percent: 80, load: undefined } })
    expect(parseQuickAdd('squat 4x5 al 77,5%').patch.percent).toBe(77.5)
    expect(parseQuickAdd('squat 4x5 80').patch).toEqual({ sets: 4, target: { min: 5, max: 5 }, load: '80', percent: undefined })
  })
  it('chi riceve un modello con le percentuali non eredita i chili vecchi', () => {
    const merged = mergeTemplate([day('a', 1, block('b', slot('1', 'squat', { percent: 80 }), slot('2', 'panca')))], [day('a', 1, block('b', slot('1', 'squat', { load: '70' }), slot('2', 'panca', { load: '50' })))])
    expect(merged[0]!.blocks[0]!.slots.map(s => s.load)).toEqual([undefined, '50'])
  })
  it('con una percentuale propone le ripetizioni della scheda e nessun aumento automatico', () => {
    const planned = slot('1', 'squat', { percent: 85, load: '102.5', target: { min: 3, max: 3 }, progression: { step: '2.5', when: 'done' } })
    expect(suggestSet(planned, 0, [], [log('1', 0, '95', 5)])).toEqual({ weightKg: '102.5', amount: 3 })
    const done = [0, 1, 2].map(i => log('1', i, '102.5', 5))
    const days = [day('a', 1, block('b', planned))]
    expect(proposeLoads({ id: 's', startedAt: 0, status: 'completed', snapshot: { day: days[0]!, exercises: [] }, sets: done }, days)).toEqual([])
  })
})

describe('settimane programmate', () => {
  const base = [day('a', 1, block('b', slot('1', 'squat', { load: '80' })), block('c', slot('2', 'curl', { load: '10' }))), day('z', 2, block('d', slot('9', 'panca')))]
  it('crea una settimana per passo, cambia solo gli esercizi scelti e sposta avanti le altre', () => {
    const days = applyScheme(base, 1, ['1'], SCHEMES.linear)
    expect(days.map(d => d.week)).toEqual([1, 2, 3, 4, 5])
    const squat = days.slice(0, 4).map(d => d.blocks[0]!.slots[0]!)
    expect(squat.map(s => [s.percent, s.sets, s.target.max, s.load])).toEqual([[70, 4, 8, undefined], [75, 4, 6, undefined], [80, 4, 5, undefined], [60, 3, 5, undefined]])
    expect(days.slice(0, 4).map(d => d.blocks[1]!.slots[0]!.load)).toEqual(['10', '10', '10', '10'])
    expect(days[4]!.blocks[0]!.slots[0]!.exerciseId).toBe('panca')
    expect(new Set(days.flatMap(d => d.blocks).flatMap(b => b.slots).map(s => s.id)).size).toBe(9)
    expect(base[0]!.blocks[0]!.slots[0]!.load).toBe('80')
  })
})

describe('test del massimale', () => {
  const test = { ...slot('1', 'squat'), ...testPatch(1) } as Slot
  it('parte prudente e sale secondo il margine', () => {
    expect(suggestAttempt(test, [], '120', '2.5')).toEqual({ weightKg: '110', amount: 1, enough: false })
    expect(suggestAttempt(test, [log('1', 0, '110', 1, 3)], '120', '2.5').weightKg).toBe('120')
    expect(suggestAttempt(test, [log('1', 0, '110', 1, 1)], '120', '2.5').weightKg).toBe('112.5')
    expect(suggestAttempt(test, [log('1', 0, '40', 1, 1)], undefined, '5').weightKg).toBe('45')
    expect(suggestAttempt(test, [], undefined, '2.5').weightKg).toBeNull()
  })
  it('al limite o con ripetizioni mancate si ferma', () => {
    expect(suggestAttempt(test, [log('1', 0, '125', 1, 0)], '120', '2.5').enough).toBe(true)
    expect(suggestAttempt({ ...test, test: 5 }, [log('1', 0, '100', 3, 1)], '120', '2.5').enough).toBe(true)
  })
  it('da cinque ripetizioni ricava il massimale, solo a allenamento concluso', () => {
    const snapshot = { day: day('a', 1, block('b', { ...test, test: 5 })), exercises: [] }
    const sets = [log('1', 0, '100', 5), log('1', 1, '105', 5)]
    expect(testResults({ status: 'completed', snapshot, sets })).toEqual([{ slotId: '1', exerciseId: 'squat', to: '122.5' }])
    expect(testResults({ status: 'active', snapshot, sets })).toEqual([])
    expect(testResults({ status: 'completed', snapshot, sets: [] })).toEqual([])
  })
  it('segnala una stima più alta solo se è netta e da poche ripetizioni', () => {
    expect(higherEstimate('120', [log('1', 0, '110', 5)])).toBe('128.3')
    expect(higherEstimate('120', [log('1', 0, '105', 5)])).toBeUndefined()
    expect(higherEstimate('120', [log('1', 0, '100', 12)])).toBeUndefined()
  })
})

describe('serie per muscolo', () => {
  it('confronta con l\'obiettivo e mostra anche i muscoli dimenticati', () => {
    const rows = volumeAgainst([['petto', 12], ['schiena', 20], ['spalle', 4]], { petto: { min: 10, max: 14 }, schiena: { min: 10, max: 16 }, glutei: { min: 6, max: 10 } })
    expect(rows.map(r => [r.muscle, r.sets, r.state])).toEqual([['schiena', 20, 'over'], ['petto', 12, 'in'], ['spalle', 4, 'free'], ['glutei', 0, 'under']])
  })
  it('l\'obiettivo si salva con la bozza', () => {
    expect(programDraftSchema.parse({ name: 'a', days: [], volume: { petto: { min: 10, max: 14 } } }).volume).toEqual({ petto: { min: 10, max: 14 } })
    expect(programDraftSchema.safeParse({ name: 'a', days: [], volume: { petto: { min: 15, max: 14 } } }).success).toBe(false)
  })
})

describe('blocchi a tempo', () => {
  const timed = (id: string) => id === 'bici'
  const pair = block('b', slot('1', 'bici'), slot('2', 'burpee', { target: { min: 10, max: 10 } }))
  it('intervalli: lavoro e pausa a turno, senza pausa finale', () => {
    const b = withCircuit(pair, { kind: 'interval', work: 40, rest: 20 }, 2, timed)
    expect(b.slots.map(s => [s.sets, s.target.max])).toEqual([[2, 40], [2, 10]])
    const phases = circuitPhases(b)
    expect(phases.map(p => `${p.kind} ${p.from}-${p.to}`)).toEqual(['ready 0-10', 'work 10-50', 'rest 50-70', 'work 70-110', 'rest 110-130', 'work 130-170', 'rest 170-190', 'work 190-230'])
    expect(circuitAt(phases, 0)).toMatchObject({ phase: { kind: 'ready' }, left: 10 })
    expect(circuitAt(phases, 49_900)).toMatchObject({ phase: { kind: 'work', slotId: '1' }, left: 1, next: { kind: 'rest' } })
    expect(circuitAt(phases, 230_000)).toBeUndefined()
    expect(estimateMinutes([b])).toBe(4)
  })
  it('registra solo il lavoro svolto', () => {
    const b = withCircuit(pair, { kind: 'interval', work: 40, rest: 20 }, 2, timed)
    expect(circuitSets(b, 230_000, timed)).toEqual([{ slotId: '1', setIndex: 0, amount: 40 }, { slotId: '2', setIndex: 0, amount: 10 }, { slotId: '1', setIndex: 1, amount: 40 }, { slotId: '2', setIndex: 1, amount: 10 }])
    expect(circuitSets(b, 155_000, timed).at(-1)).toEqual({ slotId: '1', setIndex: 1, amount: 25 })
    expect(circuitSets(b, 140_000, timed)).toHaveLength(2)
    expect(circuitSets(b, 100_000, timed)).toHaveLength(1)
  })
  it('emom: un esercizio per ogni intervallo, a rotazione', () => {
    const b = withCircuit(pair, { kind: 'emom', every: 60 }, 5, timed)
    const phases = circuitPhases(b)
    expect(phases).toHaveLength(11)
    expect(phases.at(-1)).toMatchObject({ slotId: '2', round: 4, to: 610 })
    expect(b.restSeconds).toBe(0)
  })
  it('amrap: un solo tempo, i giri li conta chi si allena; togliendo il tempo torna un blocco normale', () => {
    const b = withCircuit(pair, { kind: 'amrap', seconds: 600 }, 8, timed)
    expect(b.slots.map(s => s.sets)).toEqual([1, 1])
    expect(circuitPhases(b).at(-1)).toMatchObject({ kind: 'work', from: 10, to: 610 })
    expect(circuitSets(b, 610_000, timed)).toEqual([])
    expect(withCircuit(b, undefined, 1, timed)).toMatchObject({ restSeconds: 90 })
    expect(withCircuit(b, undefined, 1, timed)).not.toHaveProperty('timer')
  })
})

describe('serie di test e blocchi a tempo', () => {
  const day = (block: object) => ({ day: { id: 'd', name: 'A', week: 1, estimatedMinutes: 1, blocks: [{ id: 'b', restSeconds: 0, ...block }] }, exercises: [] }) as never
  const s = (over = {}) => ({ id: 's', exerciseId: 'x', sets: 3, target: { min: 5, max: 5 }, alternatives: [], ...over })
  const after = (block: object, sets: number, logged: number) => { const { sets: n, planned } = withSets(day(block), 's', sets, logged).day.blocks[0]!.slots[0]!; return [n, planned] }
  it('un test finisce dove ci si ferma, senza serie mancanti', () => expect(after({ slots: [s({ test: 1 })] }, 2, 2)).toEqual([2, undefined]))
  it('una serie normale non scende sotto quelle previste', () => expect(after({ slots: [s()] }, 1, 1)).toEqual([3, 3]))
  it('un intervallo interrotto ricorda i giri previsti', () => expect(after({ timer: { kind: 'interval', work: 40, rest: 20 }, slots: [s()] }, 1, 1)).toEqual([1, 3]))
  it('un amrap conta i giri, senza un numero dovuto', () => expect(after({ timer: { kind: 'amrap', seconds: 300 }, slots: [s({ sets: 1 })] }, 5, 5)).toEqual([5, undefined]))
  it('mai sotto le serie già registrate', () => expect(after({ slots: [s({ test: 3 })] }, 1, 3)).toEqual([3, undefined]))
})
