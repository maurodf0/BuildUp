import { describe, expect, it } from 'vitest'
import { applyLoads, averageOf, bestEstimate, estimatedMax, lastDays, packageState, prepareHealthImport, proposeLoads, ruleAll, setsPerMuscle, sleepByDay } from '../src/index.ts'
import type { Day, DoneSession, LoggedSet, Slot } from '../src/index.ts'

const slot = (over: Partial<Slot> = {}): Slot => ({ id: 's', exerciseId: 'panca', sets: 3, target: { min: 6, max: 8 }, alternatives: [], progression: { step: '2.5', when: 'top' }, ...over })
const day = (s: Slot, id = 'd', week = 1): Day => ({ id, name: 'A', week, estimatedMinutes: 1, blocks: [{ id: `b${id}`, restSeconds: 60, slots: [s] }] })
const sets = (weights: (string | null)[], amounts: number[], exerciseId = 'panca'): LoggedSet[] => weights.map((weightKg, i) => ({ id: `${i}`, slotId: 's', exerciseId, setIndex: i, weightKg, amount: amounts[i]!, performedAt: i, rev: 1 }))
const session = (s: Slot, done: LoggedSet[], status = 'completed'): DoneSession => ({ id: 'x', startedAt: 1, status, snapshot: { day: day(s), exercises: [] }, sets: done })

describe('progressione', () => {
  it('propone il passo del coach quando tutte le serie arrivano in cima', () => {
    const s = slot({ load: '80' })
    expect(proposeLoads(session(s, sets(['80', '80', '80'], [8, 8, 9])), [day(s)])).toEqual([{ sessionId: 'x', slotId: 's', targetId: 's', exerciseId: 'panca', from: '80', to: '82.5' }])
  })
  it('usa il carico più basso della seduta, anche senza carico prescritto', () => {
    const s = slot({ progression: { step: '1.25', when: 'top' } })
    expect(proposeLoads(session(s, sets(['62.5', '60', '62.5'], [8, 8, 8])), [day(s)])[0]).toMatchObject({ from: '60', to: '61.25' })
  })
  it.each([
    ['una serie sotto il massimo', slot(), sets(['80', '80', '80'], [8, 8, 7]), 'completed'],
    ['una serie saltata', slot(), sets(['80', '80'], [8, 8]), 'completed'],
    ['carico più basso di quello prescritto', slot({ load: '80' }), sets(['80', '75', '80'], [8, 8, 8]), 'completed'],
    ['esercizio sostituito', slot(), sets(['80', '80', '80'], [8, 8, 8], 'chest'), 'completed'],
    ['corpo libero', slot(), sets([null, null, null], [8, 8, 8]), 'completed'],
    ['allenamento non finito', slot(), sets(['80', '80', '80'], [8, 8, 8]), 'active'],
    ['nessuna regola', slot({ progression: undefined }), sets(['80', '80', '80'], [8, 8, 8]), 'completed'],
  ])('tace con %s', (_, s, done, status) => expect(proposeLoads(session(s, done, status), [day(s)])).toEqual([]))
  it('con "done" basta il minimo dell\'intervallo', () => {
    const s = slot({ progression: { step: '2.5', when: 'done' } })
    expect(proposeLoads(session(s, sets(['80', '80', '80'], [6, 7, 6])), [day(s)])).toHaveLength(1)
  })
  it('con più settimane aumenta la settimana dopo, e tace se il coach l\'ha già alzata', () => {
    const s = slot({ load: '80' })
    const next = (load?: string) => [day(s), day(slot({ id: 's2', load }), 'd2', 2)]
    const done = session(s, sets(['80', '80', '80'], [8, 8, 8]))
    const days = next('80')
    const [proposal] = proposeLoads(done, days)
    expect(proposal).toMatchObject({ targetId: 's2', to: '82.5' })
    expect(applyLoads(days, [proposal!]).map(d => d.blocks[0]!.slots[0]!.load)).toEqual(['80', '82.5'])
    expect(proposeLoads(done, next('85'))).toEqual([])
    expect(proposeLoads(done, [day(s), day(slot({ id: 's2', exerciseId: 'squat' }), 'd2', 2)])).toEqual([])
  })
})

it('massimale stimato: solo dove la stima regge', () => {
  expect([estimatedMax('100', 1), estimatedMax('100', 5), estimatedMax('100', 13), estimatedMax(null, 5), estimatedMax('0', 5)]).toEqual([100, 116.7, undefined, undefined, undefined])
  expect(bestEstimate([{ weightKg: '100', amount: 3 }, { weightKg: '90', amount: 10 }])).toBe(120)
})
it('serie per muscolo e settimana', () => {
  const now = new Date(2026, 11, 30, 12).getTime()
  const at = (d: number) => now - d * 86_400_000
  const s = (d: number, n: number, status = 'completed') => ({ startedAt: at(d), status, sets: sets(Array(n).fill('80'), Array(n).fill(8)) })
  expect(setsPerMuscle([s(0, 3), s(7, 4), s(7, 1), s(1, 2, 'active'), s(60, 9)], () => 'petto', 3, now)).toEqual([{ muscle: 'petto', weeks: [0, 5, 3], total: 8 }])
})
it('pacchetto: sedute, scadenza e da incassare', () => {
  const p = { sessions: 3, price: '120', paid: '50.5', endsOn: '2027-01-31', uses: ['2026-12-01'] }
  expect(packageState(p, '2026-12-30')).toEqual({ left: 2, due: '69.5', state: 'open' })
  expect(packageState({ ...p, uses: ['a', 'b'] }, '2026-12-30').state).toBe('ending')
  expect(packageState({ ...p, uses: ['a', 'b', 'c'] }, '2026-12-30').state).toBe('finished')
  expect(packageState({ ...p, sessions: null }, '2027-01-24')).toMatchObject({ left: null, state: 'ending' })
  expect(packageState({ ...p, sessions: null }, '2027-02-01').state).toBe('finished')
  expect(packageState({ ...p, price: null, endsOn: null }, '2026-12-30')).toEqual({ left: 2, due: '0', state: 'open' })
})
describe('dati giornalieri', () => {
  const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime()
  it('il sonno vale per il giorno del risveglio e due app non si sommano', () => {
    expect(sleepByDay([
      { start: at(1, 23), end: at(2, 6), source: 'a' }, { start: at(1, 22), end: at(2, 6), source: 'b' },
      { start: at(2, 5), end: at(2, 7), source: 'a' }, { start: at(2, 14), end: at(2, 15), source: 'a' },
    ])).toEqual([{ day: '2026-12-02', kind: 'sleep', value: 540 }])
  })
  it('importa i totali e scarta ciò che non è plausibile', () => {
    expect(prepareHealthImport({ weights: [], sessions: [], daily: [{ day: '2026-12-01', steps: 8123.4, burned: 2300 }, { day: '2026-12-02', steps: 999_999, eaten: 0 }] })[0]!.daily)
      .toEqual([{ day: '2026-12-01', kind: 'steps', value: 8123 }, { day: '2026-12-01', kind: 'burned', value: 2300 }])
  })
  it('un giorno senza dato non vale zero', () => {
    const days = lastDays([{ day: '2026-12-30', kind: 'steps', value: 9000 }, { day: '2026-12-28', kind: 'steps', value: 5000 }], 'steps', 3, '2026-12-30')
    expect(days.map(d => d.value)).toEqual([5000, null, 9000])
    expect(averageOf(days)).toBe(7000)
  })
})
it('una regola sola per tutta la scheda, con il passo di ogni esercizio', () => {
  const days = [day(slot({ progression: undefined })), day(slot({ id: 's2', exerciseId: 'plank', progression: undefined }), 'd2')]
  const ruled = ruleAll(days, 'done', id => id === 'panca' ? '5' : undefined)
  expect(ruled.map(d => d.blocks[0]!.slots[0]!.progression)).toEqual([{ step: '5', when: 'done' }, undefined])
  expect(ruleAll(ruled, undefined, () => '5')[0]!.blocks[0]!.slots[0]!.progression).toBeUndefined()
})
