import { describe, expect, it } from 'vitest'
import { angleOf, applyStall, filledMoments, findStall, goalInputSchema, goalPoint, goalProgress, goalShare, loadJump, loadWeeks, momentsSchema, momentTime, nextStepOn, pathEnd, pathInputSchema, pathSteps, pathWeek, stallAdvice, stallPatch, stallSlots } from '../src/index.ts'
import type { Day, GoalPoint, Slot } from '../src/index.ts'

const DAY = 86_400_000
const now = new Date(2026, 11, 30, 18).getTime()
const slot = (id: string, more: Partial<Slot> = {}): Slot => ({ id, exerciseId: 'squat', sets: 3, target: { min: 8, max: 10 }, alternatives: [], ...more })
const day = (id: string, week: number, slots: Slot[]): Day => ({ id, name: id, week, estimatedMinutes: 10, blocks: [{ id: `b${id}`, restSeconds: 90, slots }] })

describe('carico nel tempo', () => {
  const session = (daysAgo: number, sets: number, rir: number | null = null) => ({ startedAt: now - daysAgo * DAY, endedAt: now - daysAgo * DAY + 3_600_000, status: 'completed', sets: Array.from({ length: sets }, () => ({ exerciseId: 'squat', weightKg: '50', amount: 10, rir })) })
  it('somma serie, kg e margine per settimana', () => {
    const weeks = loadWeeks([session(0, 10, 2), session(1, 6), session(7, 12, 1)], 3, now)
    expect(weeks.map(w => [w.workouts, w.sets, w.volume, w.rir])).toEqual([[0, 0, 0, null], [1, 12, 6000, 1], [2, 16, 8000, 2]])
  })
  it('avvisa solo se una settimana supera di molto le quattro prima', () => {
    const list = (...sets: number[]) => sets.map((n, at) => ({ at, sets: n, volume: n * 100 }))
    expect(loadJump(list(30, 30, 30, 30, 45))).toMatchObject({ kind: 'sets', value: 45, usual: 30, at: 4 })
    expect(loadJump(list(30, 30, 30, 30, 45, 10))).toMatchObject({ value: 45 })
    expect(loadJump(list(30, 32, 30, 30, 36))).toBeUndefined()
    // Poche serie in più non contano, e senza storia non si giudica.
    expect(loadJump(list(8, 8, 8, 8, 13))).toBeUndefined()
    expect(loadJump(list(0, 0, 20, 20, 60))).toBeUndefined()
    // Al rientro da una pausa il confronto è con le settimane allenate.
    expect(loadJump(list(30, 30, 0, 30, 32))).toBeUndefined()
  })
  it('guarda anche i kg', () => {
    expect(loadJump([5000, 5000, 5000, 5000, 9000].map((volume, at) => ({ at, sets: 30, volume })))).toMatchObject({ kind: 'volume', usual: 5000 })
  })
})

describe('obiettivi con data', () => {
  const goal = { kind: 'lift' as const, startsOn: '2026-12-01', dueOn: '2027-01-30', target: 100, start: 80 }
  const at = (day: string) => Date.parse(`${day}T12:00:00Z`)
  const point = (day: string, value: number): GoalPoint => ({ at: at(day), value })
  it('dice se si è in linea o in ritardo', () => {
    expect(goalProgress(goal, [point('2026-12-28', 90)], null, '2026-12-31')).toMatchObject({ current: 90, expected: 90, state: 'ok' })
    expect(goalProgress(goal, [point('2026-12-28', 84)], null, '2026-12-31')).toMatchObject({ state: 'behind' })
    expect(goalProgress(goal, [point('2026-12-28', 84)], null, '2027-02-01')).toMatchObject({ state: 'over' })
    expect(goalProgress(goal, [], null, '2026-12-31')).toMatchObject({ state: 'nodata', current: null })
  })
  it('funziona anche quando il valore deve scendere', () => {
    const lose = { ...goal, kind: 'weight' as const, start: 80, target: 70 }
    expect(goalProgress(lose, [point('2026-12-30', 74.5)], null, '2026-12-31').state).toBe('ok')
    expect(goalProgress(lose, [point('2026-12-10', 74), point('2026-12-30', 79)], null, '2026-12-31')).toMatchObject({ state: 'behind', current: 79 })
    expect(goalShare({ kind: 'weight', start: 80, target: 70 }, 75)).toBe(0.5)
    expect(goalShare({ kind: 'lift', start: null, target: 100 }, 102)).toBe(1)
  })
  it('senza partenza usa il primo dato, e un traguardo raggiunto resta tale', () => {
    expect(goalProgress({ ...goal, start: null }, [point('2026-12-02', 82)], null, '2026-12-03').start).toBe(82)
    expect(goalProgress(goal, [], at('2026-12-20'), '2027-03-01')).toMatchObject({ state: 'reached', reachedOn: '2026-12-20' })
  })
  it('traduce una serie nelle ripetizioni dell\'obiettivo', () => {
    expect(goalPoint({ weightKg: '90', amount: 5, performedAt: 1 }, 1)?.value).toBe(105)
    expect(goalPoint({ weightKg: '90', amount: 5, performedAt: 1 }, 5)?.value).toBe(90)
    expect(goalPoint({ weightKg: '50', amount: 20, performedAt: 1 }, 10)?.value).toBe(50)
    expect(goalPoint({ weightKg: null, amount: 5, performedAt: 1 }, 1)).toBeUndefined()
  })
  it('rifiuta date al contrario e un carico senza esercizio', () => {
    const input = { kind: 'lift', exerciseId: 'x', target: '100', startsOn: '2026-12-01', dueOn: '2027-01-01' }
    expect(goalInputSchema.safeParse(input).success).toBe(true)
    expect(goalInputSchema.safeParse({ ...input, dueOn: '2026-11-01' }).success).toBe(false)
    expect(goalInputSchema.safeParse({ ...input, exerciseId: null }).success).toBe(false)
  })
})

describe('carichi fermi', () => {
  const set = (weeksAgo: number, weightKg: string, amount: number, rir: number | null = null, shift = 0) => ({ weightKg, amount, rir, performedAt: now - (weeksAgo * 7 + shift) * DAY })
  it('trova quattro settimane senza progressi', () => {
    expect(findStall([3, 2, 1, 0].map(w => set(w, '80', 8, 1)), now)).toMatchObject({ weeks: 4, best: { weightKg: '80', amount: 8 }, rir: 1, weightKg: '80' })
  })
  it('una ripetizione in più è un progresso', () => {
    expect(findStall([set(3, '80', 8), set(2, '80', 8), set(1, '80', 8), set(0, '80', 9)], now)).toBeUndefined()
  })
  it('un giorno leggero non nasconde e non inventa uno stallo', () => {
    const light = [3, 2, 1, 0].map(w => set(w, '60', 8, null, 1))
    expect(findStall([...light, set(3, '80', 8), set(2, '82.5', 8), set(1, '85', 8), set(0, '87.5', 8)], now)).toBeUndefined()
    expect(findStall([...light, ...[3, 2, 1, 0].map(w => set(w, '80', 8))], now)?.weightKg).toBe('80')
  })
  it('tace con poche settimane o se l\'esercizio è vecchio', () => {
    expect(findStall([2, 1, 0].map(w => set(w, '80', 8)), now)).toBeUndefined()
    expect(findStall([9, 8, 7, 6].map(w => set(w, '80', 8)), now)).toBeUndefined()
  })
  it('consiglia in base al margine', () => {
    expect([null, 4, 2, 0.5].map(stallAdvice)).toEqual(['deload', 'raise', 'reps', 'deload'])
  })
  it('calcola la modifica, arrotondata al passo', () => {
    const stall = { weightKg: '80', score: 100 }
    expect(stallPatch('raise', slot('a', { load: '80' }), stall, '2.5')).toEqual({ load: '82.5' })
    expect(stallPatch('deload', slot('a'), stall, '2.5')).toEqual({ load: '72.5', progression: { step: '2.5', when: 'top' } })
    expect(stallPatch('deload', slot('a', { load: '10', progression: { step: '5', when: 'done' } }), stall, '2.5')).toEqual({ load: '7.5' })
    expect(stallPatch('reps', slot('a'), stall, '2.5')).toEqual({ target: { min: 4, max: 6 }, load: '80' })
    expect(stallPatch('variant', slot('a', { load: '80' }), stall, '2.5', 'pressa')).toEqual({ exerciseId: 'pressa', load: undefined })
  })
  it('cambia solo le settimane che restano, e mai percentuali, test o blocchi a tempo', () => {
    const days = [day('1', 1, [slot('a')]), day('2', 2, [slot('b'), slot('p', { percent: 80 }), slot('t', { test: 1 })]), { ...day('3', 3, [slot('c')]), blocks: [{ id: 'x', restSeconds: 0, timer: { kind: 'emom' } as never, slots: [slot('c')] }] }]
    expect(stallSlots(days, 'squat', '1').map(s => s.id)).toEqual(['b'])
    // Nell'ultima settimana la scheda ricomincia.
    expect(stallSlots(days, 'squat', '3').map(s => s.id)).toEqual(['a', 'b'])
    const next = applyStall(days, new Map([['b', { exerciseId: 'pressa', load: undefined }]]))
    expect(next[1]!.blocks[0]!.slots[0]).toMatchObject({ id: 'b', exerciseId: 'pressa' })
    expect('load' in next[1]!.blocks[0]!.slots[0]!).toBe(false)
  })
})

describe('percorsi', () => {
  const id = '11111111-1111-4111-8111-111111111111'
  const input = { name: 'Dodici settimane', weeks: 12, content: { programs: [{ id: 'b', week: 5, templateId: id }, { id: 'a', week: 1, templateId: id }], checks: [{ id: 'c', week: 2, templateId: id, everyWeeks: 4 }] } }
  it('mette ogni passo alla sua data', () => {
    const steps = pathSteps(pathInputSchema.parse(input), '2027-01-04')
    expect(steps.filter(s => s.kind === 'program').map(s => [s.key, s.on, s.until])).toEqual([['a', '2027-01-04', '2027-01-31'], ['b', '2027-02-01', '2027-03-28']])
    expect(steps.filter(s => s.kind === 'check').map(s => [s.key, s.on, s.until])).toEqual([['c:2', '2027-01-11', '2027-01-17'], ['c:6', '2027-02-08', '2027-02-14'], ['c:10', '2027-03-08', '2027-03-14']])
    expect(pathEnd('2027-01-04', 12)).toBe('2027-03-28')
  })
  it('conta la settimana in corso, anche a cavallo dell\'ora legale', () => {
    expect(['2027-01-03', '2027-01-04', '2027-01-11', '2027-03-29'].map(d => pathWeek('2027-01-04', d))).toEqual([0, 1, 2, 13])
    expect(nextStepOn([{ on: '2027-02-01', state: 'waiting' }, { on: '2027-01-04', state: 'done' }])).toBe('2027-02-01')
    expect(nextStepOn([{ on: '2027-01-04', state: 'done' }])).toBeNull()
  })
  it('rifiuta passi oltre la fine, doppioni e fasi troppo lunghe', () => {
    const bad = (content: object) => pathInputSchema.safeParse({ ...input, content }).success
    expect(bad(input.content)).toBe(true)
    expect(bad({ programs: [{ id: 'a', week: 13, templateId: id }] })).toBe(false)
    expect(bad({ programs: [{ id: 'a', week: 1, templateId: id }, { id: 'b', week: 1, templateId: id }] })).toBe(false)
    expect(bad({ phases: [{ id: 'f', kind: 'volume', weeks: 13 }] })).toBe(false)
  })
})

describe('segni sul video', () => {
  it('misura gli angoli', () => {
    expect(angleOf([[0, 0.5], [0.5, 0.5], [0.5, 0]])).toBe(90)
    expect(angleOf([[0, 0.5], [0.5, 0.5], [1, 0.5]])).toBe(180)
  })
  it('valida le forme e scarta i momenti vuoti', () => {
    expect(momentsSchema.safeParse([{ at: 1, shapes: [{ kind: 'angle', points: [[0, 0], [1, 1]] }] }]).success).toBe(false)
    expect(filledMoments([{ at: 3, note: 'Ginocchia', shapes: [] }, { at: 1, note: ' ', shapes: [] }, { at: 2, note: '', shapes: [{ kind: 'line', points: [[0, 0], [1, 1]] }] }]).map(m => m.at)).toEqual([2, 3])
    expect(momentTime(65.42)).toBe('1:05,4')
  })
})
