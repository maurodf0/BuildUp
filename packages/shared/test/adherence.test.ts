import { describe, expect, it } from 'vitest'
import { addDays, adherence, adherenceBand, weekStart } from '../src/index.ts'
import type { AdherenceData, Day } from '../src/index.ts'

// Mercoledì: la settimana in corso è a metà.
const now = new Date(2027, 2, 17, 10).getTime()
const monday = weekStart(now)
const at = (week: number, day: number, hour = 18) => addDays(monday, week * 7 + day) + hour * 3_600_000
const iso = (x: number) => { const d = new Date(x); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
const day: Day = { id: 'd', name: 'A', week: 1, estimatedMinutes: 40, blocks: [{ id: 'b', restSeconds: 90, slots: [
  { id: 's', exerciseId: 'e', sets: 4, target: { min: 8, max: 8 }, alternatives: [] },
  { id: 'x', exerciseId: 'f', sets: 3, target: { min: 8, max: 8 }, alternatives: [], added: true },
] }] }
const session = (startedAt: number, sets = 4, free = false) => ({ day, free, startedAt, status: 'completed', sets: Array.from({ length: sets }, (_, i) => ({ slotId: 's', setIndex: i, rir: i ? null : 2 })) })
const base: AdherenceData = { perWeek: 3, since: at(-10, 0), sessions: [], targets: [], daily: [], habits: null, habitsSince: null, checks: [], weightDays: [], hasPerson: false }
const target = { kcal: 2000, protein: 100, carbs: 200, fat: 60, note: '', plan: null, since: at(-1, 0, 1), until: null }

describe('aderenza', () => {
  it('conta fatti e saltati settimana per settimana, senza compensare né contare quella in corso', () => {
    const sessions = [...[0, 1, 2, 3].map(d => session(at(-1, d))), session(at(-2, 0)), session(at(-2, 1)), session(at(0, 0))]
    const a = adherence({ ...base, sessions }, 4, now)
    // Quattro settimane chiuse da tre: 3 (non 4) + 2 + 0 + 0.
    expect(a.areas.workouts).toEqual({ done: 5, of: 12 })
    expect(a.skipped).toBe(7)
    expect(a.weeks.at(-1)).toMatchObject({ current: true, workouts: { done: 1, of: 3 } })
    expect(a.weeks).toHaveLength(5)
  })
  it('chiede solo la parte di settimana rimasta quando si comincia a metà', () => {
    const a = adherence({ ...base, since: at(-1, 4), sessions: [session(at(-1, 4))] }, 4, now)
    expect(a.areas.workouts).toEqual({ done: 1, of: 1 })
    expect(a.score).toBe(100)
  })
  it('le serie aggiunte e gli allenamenti liberi non sono dovuti', () => {
    const a = adherence({ ...base, sessions: [session(at(-1, 0), 3), session(at(-1, 1), 4, true)] }, 4, now)
    expect(a.areas.sets).toEqual({ done: 3, of: 4 })
    expect(a.extra).toBe(1)
    expect(a.areas.workouts!.done).toBe(1)
    expect(a.filled.effort).toEqual({ done: 2, of: 7 })
  })
  it('calorie: distingue i giorni segnati da quelli in linea, e oggi non conta', () => {
    const daily = [[-1, 0, 2100], [-1, 1, 2500], [-1, 2, 1850], [0, 0, 2000], [0, 2, 500]].map(([w, d, value]) => ({ day: iso(at(w!, d!)), kind: 'eaten' as const, value: value! }))
    const a = adherence({ ...base, targets: [target], daily }, 4, now)
    // Dal lunedì scorso a ieri: nove giorni.
    expect(a.filled.calories).toEqual({ done: 4, of: 9 })
    expect(a.areas.calories).toEqual({ done: 3, of: 9 })
  })
  it('calorie dei giorni on e off secondo gli allenamenti fatti', () => {
    const days = [{ id: 'on', name: 'On', kcal: 2600, protein: 1, carbs: 1, fat: 1 }, { id: 'off', name: 'Off', kcal: 1800, protein: 1, carbs: 1, fat: 1 }]
    const plan = { mode: 'training' as const, days, supplements: [] } as any
    const daily = [{ day: iso(at(-1, 0)), kind: 'eaten' as const, value: 2600 }, { day: iso(at(-1, 1)), kind: 'eaten' as const, value: 2600 }]
    expect(adherence({ ...base, sessions: [session(at(-1, 0))], targets: [{ ...target, plan }], daily }, 4, now).areas.calories!.done).toBe(1)
  })
  it('check e abitudini contano solo da quando sono stati chiesti', () => {
    const checks = [{ dueOn: iso(at(-1, 0)), submittedAt: at(-1, 5) }, { dueOn: iso(at(-2, 0)), submittedAt: null }, { dueOn: iso(at(0, 5)), submittedAt: null }]
    const daily = [{ day: iso(at(0, 0)), kind: 'steps' as const, value: 9000 }, { day: iso(at(0, 1)), kind: 'steps' as const, value: 3000 }]
    const a = adherence({ ...base, checks, daily, habits: { steps: 8000, sleep: null, water: null }, habitsSince: at(-1, 6) }, 4, now)
    expect(a.areas.checks).toEqual({ done: 1, of: 2 })
    expect(a.lateChecks).toBe(1)
    expect(a.areas.habits).toEqual({ done: 1, of: 3 })
    expect(a.filled.habits).toEqual({ done: 2, of: 3 })
  })
  it('senza una settimana intera non dà un punteggio, e ciò che non è chiesto non pesa', () => {
    expect(adherence({ ...base, since: at(0, 0) }, 4, now).score).toBeUndefined()
    expect(adherence({ ...base, perWeek: null }, 4, now)).toMatchObject({ areas: {}, skipped: 0 })
    const all = [-1, -2, -3, -4].flatMap(w => [0, 2, 4].map(d => session(at(w, d))))
    expect(adherence({ ...base, sessions: all }, 4, now).score).toBe(100)
    expect([100, 60, 10].map(adherenceBand)).toEqual(['high', 'mid', 'low'])
  })
  it('chi salta metà degli allenamenti non recupera con le serie di quelli fatti', () => {
    const half = [-1, -2, -3, -4].flatMap(w => [0, 2].map(d => session(at(w, d))))
    expect(adherence({ ...base, perWeek: 4, sessions: half }, 4, now).score).toBe(50)
  })
  it('il periodo precedente si calcola con l\'inizio di questo', () => {
    const now4 = adherence(base, 4, now)
    expect(adherence({ ...base, sessions: [session(at(-5, 0))] }, 4, now4.from).areas.workouts).toEqual({ done: 1, of: 12 })
  })
})
