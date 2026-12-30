import { workoutMinutes } from '../src/history.ts'
import { describe, expect, it } from 'vitest'
import { attendance, comparableFolds, datedPhases, extraRounds, foldSum, foldsSchema, hasEquipment, lightenWeek, limitFor, phaseOn, phasePlanSchema, platesFor, proposeLoads, stressOf, suggestExtra, syncOperationSchema, techniqueAt, techniqueSchema, volumeOf, warmupFor } from '../src/index.ts'
import type { Day, LoggedSet } from '../src/index.ts'
import { baseExercises } from '../src/library.ts'

const drop = techniqueSchema.parse({ kind: 'drop' })
const day = (over = {}): Day => ({ id: 'd', name: 'A', week: 1, estimatedMinutes: 1, blocks: [{ id: 'b', restSeconds: 90, slots: [{ id: 's', exerciseId: 'e', sets: 3, target: { min: 6, max: 8 }, load: '80', alternatives: [], ...over }] }] })

describe('tecniche', () => {
  it('valgono sull\'ultima serie o su tutte', () => {
    expect([0, 1, 2].map(i => !!techniqueAt({ sets: 3, technique: drop }, i))).toEqual([false, false, true])
    expect(techniqueAt({ sets: 3, technique: { ...drop, sets: 'all' } }, 0)).toBeDefined()
    expect(extraRounds({ ...drop, kind: 'amrap' })).toBe(0)
  })
  it('drop: toglie peso e resta su un carico che esiste', () => {
    const first = suggestExtra(drop, { weightKg: '82.5', amount: 8 }, [], '2.5')
    expect(first).toEqual({ weightKg: '65', amount: 8 })
    expect(suggestExtra(drop, { weightKg: '82.5', amount: 8 }, [{ weightKg: '65', amount: 7 }], '2.5')).toEqual({ weightKg: '50', amount: 7 })
    expect(suggestExtra(drop, { weightKg: null, amount: 8 }, [], '1')).toEqual({ weightKg: null, amount: 8 })
    expect(suggestExtra(drop, { weightKg: '1', amount: 8 }, [], '2.5').weightKg).toBe('0')
  })
  it('rest-pause: stesso peso, un terzo delle ripetizioni', () => {
    expect(suggestExtra({ ...drop, kind: 'restpause' }, { weightKg: '60', amount: 10 }, [], '2.5')).toEqual({ weightKg: '60', amount: 3 })
  })
  it('le mini-serie contano nel volume', () => {
    expect(volumeOf([{ weightKg: '100', amount: 5, extra: [{ weightKg: '80', amount: 5 }] }, { weightKg: null, amount: 9 }])).toBe(900)
  })
  it('una mini-serie malformata non parte', () => {
    const op = { kind: 'set.detail', opId: crypto.randomUUID(), entityId: crypto.randomUUID(), createdAt: 1, payload: { sessionId: crypto.randomUUID(), rir: 2, extra: [{ weightKg: '12,5', amount: 5 }] } }
    expect(syncOperationSchema.safeParse(op).success).toBe(false)
  })
})

describe('sforzo e progressione', () => {
  const run = (rir: number | null) => {
    const d = day({ rir: 2, progression: { step: '2.5', when: 'top' } })
    const sets = [0, 1, 2].map((setIndex): LoggedSet => ({ id: String(setIndex), slotId: 's', exerciseId: 'e', setIndex, weightKg: '80', amount: 8, performedAt: 1, rev: 1, rir: setIndex === 2 ? rir : null }))
    return proposeLoads({ id: 'x', startedAt: 1, status: 'completed', snapshot: { day: d, exercises: [] }, sets }, [d])
  }
  it('non propone un aumento a chi ha finito senza il margine previsto', () => {
    expect(run(0)).toEqual([])
    expect(run(2)).toHaveLength(1)
    expect(run(null)).toHaveLength(1)
  })
})

describe('dischi e avvicinamento', () => {
  it('sceglie i dischi per lato', () => {
    expect(platesFor('100', '20')).toEqual({ perSide: ['25', '15'], missing: '0' })
    expect(platesFor('62.5', '20')).toEqual({ perSide: ['20', '1.25'], missing: '0' })
    expect(platesFor('20', '20')).toEqual({ perSide: [], missing: '0' })
    expect(platesFor('15', '20')).toBeUndefined()
    expect(platesFor('63', '20')).toEqual({ perSide: ['20', '1.25'], missing: '0.5' })
    expect(platesFor('100', '20', ['20', '10'])).toEqual({ perSide: ['20', '20'], missing: '0' })
  })
  it('le serie salgono sempre, restano sotto il carico di lavoro e si possono caricare', () => {
    expect(warmupFor('100', '2.5', '20')).toEqual([{ weightKg: '20', amount: 10 }, { weightKg: '40', amount: 8 }, { weightKg: '60', amount: 5 }, { weightKg: '75', amount: 3 }, { weightKg: '87.5', amount: 1 }])
    expect(warmupFor('0', '2.5')).toEqual([])
    for (let kg = 5; kg <= 300; kg += 2.5) {
      for (const bar of [undefined, '20']) {
        const list = [...warmupFor(String(kg), '2.5', bar).map(s => Number(s.weightKg)), kg]
        expect(list.every((w, i) => i === 0 || w > list[i - 1]!), `${kg} ${bar}`).toBe(true)
        if (bar && kg > 20) expect(list.every(w => w >= 20)).toBe(true)
      }
    }
  })
})

describe('limitazioni', () => {
  it('riconosce le articolazioni dai nomi della libreria', () => {
    expect(stressOf('Squat con bilanciere')).toEqual(['lowerback', 'hip', 'knee', 'ankle'])
    expect(stressOf('Panca piana con bilanciere')).toEqual(['shoulder', 'wrist'])
    expect(stressOf('Leg extension')).toEqual(['knee'])
    expect(stressOf('Curl con manubri')).toEqual(['elbow'])
    expect(stressOf('Leg curl sdraiato')).toEqual(['knee'])
    // Le tavolette e il lavoro leggero sull'addome non devono accendere avvisi.
    expect(stressOf('Plank')).toEqual([])
    const silent = baseExercises.filter(e => !stressOf(e.name).length).map(e => e.muscle)
    expect(silent.filter(m => !['addome', 'schiena', 'glutei', 'spalle', 'corpo intero'].includes(m))).toEqual([])
  })
  it('avvisa per zona o per esercizio escluso', () => {
    const limits = { areas: [{ area: 'knee' as const, note: '' }], avoid: ['x'] }
    expect(limitFor({ id: 'a', name: 'Affondi indietro' }, limits)).toEqual({ avoid: false, areas: ['knee'] })
    expect(limitFor({ id: 'x', name: 'Plank' }, limits)).toEqual({ avoid: true, areas: [] })
    expect(limitFor({ id: 'a', name: 'Plank' }, limits)).toBeUndefined()
    expect(limitFor({ id: 'a', name: 'Squat' }, null)).toBeUndefined()
  })
  it('attrezzatura: vuota vuol dire palestra completa, il corpo libero c\'è sempre', () => {
    expect(hasEquipment('cavi', { equipment: [] })).toBe(true)
    expect(hasEquipment('cavi', { equipment: ['manubri'] })).toBe(false)
    expect(hasEquipment('corpo libero', { equipment: ['manubri'] })).toBe(true)
  })
})

describe('pliche', () => {
  it('confronta solo rilevazioni con gli stessi punti', () => {
    const list = [{ measuredOn: '2026-10-01', values: { chest: 10, thigh: 20 } }, { measuredOn: '2026-11-01', values: { chest: 9 } }, { measuredOn: '2026-12-01', values: { thigh: 18, chest: 8.5 } }]
    expect(comparableFolds(list).map(f => foldSum(f.values))).toEqual([30, 26.5])
    expect(comparableFolds([])).toEqual([])
    expect(foldsSchema.safeParse({ measuredOn: '2026-12-01', values: {} }).success).toBe(false)
  })
})

describe('fasi', () => {
  const plan = phasePlanSchema.parse({ startsOn: '2026-12-07', phases: [{ id: 'a', kind: 'volume', weeks: 3 }, { id: 'b', kind: 'deload', weeks: 1 }] })
  it('sono consecutive e si sa a che settimana si è', () => {
    expect(datedPhases(plan).map(p => [p.startsOn, p.endsOn])).toEqual([['2026-12-07', '2026-12-27'], ['2026-12-28', '2027-01-03']])
    expect(phaseOn(plan, '2026-12-14')).toMatchObject({ phase: { id: 'a' }, week: 2, next: { id: 'b' } })
    expect(phaseOn(plan, '2026-12-27')).toMatchObject({ week: 3 })
    expect(phaseOn(plan, '2027-01-03')).toMatchObject({ phase: { id: 'b' }, week: 1 })
    expect(phaseOn(plan, '2027-01-04')).toBeUndefined()
    expect(phaseOn(plan, '2026-12-06')).toBeUndefined()
  })
  it('lo scarico alleggerisce solo la settimana indicata', () => {
    const days = [day({ technique: drop }), { ...day({ technique: drop, progression: { step: '2.5', when: 'top' as const } }), id: 'e', week: 2 }]
    const [first, second] = lightenWeek(days, 2, () => '2.5')
    expect(first).toEqual(days[0])
    expect(second!.blocks[0]!.slots[0]).toEqual({ id: 's', exerciseId: 'e', sets: 2, target: { min: 6, max: 8 }, load: '70', alternatives: [] })
  })
})

describe('chi rallenta', () => {
  const now = Date.parse('2026-12-30T12:00:00Z')
  const ago = (...days: number[]) => days.map(d => now - d * 86_400_000)
  it('confronta con le abitudini della persona', () => {
    const regular = ago(16, 18, 20, 23, 25, 27, 30, 32, 34, 37, 39, 41)
    expect(attendance([...regular, ...ago(1, 4)], null, now)).toMatchObject({ recent: 1, before: 3, slowing: true })
    expect(attendance([...regular, ...ago(1, 3, 5, 8, 10)], 3, now).slowing).toBe(false)
    // Troppo poco storico per giudicare.
    expect(attendance(ago(20, 25), null, now).slowing).toBe(false)
  })
})

describe('durata', () => {
  it('se si conclude giorni dopo, conta l\'ultima serie', () => {
    const sets = [{ performedAt: 10 * 60_000 }, { performedAt: 50 * 60_000 }]
    expect(workoutMinutes({ startedAt: 0, endedAt: 55 * 60_000, sets })).toBe(55)
    expect(workoutMinutes({ startedAt: 0, endedAt: 4 * 86_400_000, sets })).toBe(50)
    expect(workoutMinutes({ startedAt: 0, endedAt: null, sets })).toBeUndefined()
  })
})

describe('chili spostati', () => {
  it('somma carico per ripetizioni, senza contare corpo libero e secondi', () => {
    const exercises = [{ id: 'a', measure: 'reps' }, { id: 'b', measure: 'seconds' }]
    expect(volumeOf([{ exerciseId: 'a', weightKg: '12.5', amount: 10 }, { exerciseId: 'a', weightKg: null, amount: 12 }, { exerciseId: 'b', weightKg: '40', amount: 60 }], exercises)).toBe(125)
  })
})
