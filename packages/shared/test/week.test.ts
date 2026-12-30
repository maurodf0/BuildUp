import { describe, expect, it } from 'vitest'
import { reminderTimes, weekRecap } from '../src/index.ts'
import type { WeekSession } from '../src/index.ts'

const at = (day: number, hour = 18) => new Date(2026, 11, day, hour).getTime()
const session = (startedAt: number, sets: [string, string | null, number][], status = 'completed'): WeekSession => ({
  startedAt, endedAt: startedAt + 3_600_000, status, snapshot: { exercises: [{ id: 'panca', name: 'Panca' }, { id: 'squat', name: 'Squat' }] },
  sets: sets.map(([exerciseId, weightKg, amount]) => ({ exerciseId, weightKg, amount })),
})

describe('settimana', () => {
  // Lunedì 21 dicembre 2026.
  const all = [
    session(at(8), [['panca', '65', 5]]), session(at(15), [['panca', '60', 8], ['squat', '100', 5]]),
    session(at(21), [['panca', '62.5', 8], ['squat', '105', 5]]), session(at(27, 22), [['squat', '110', 3]]), session(at(23), [['squat', '200', 1]], 'active'), session(at(28), [['squat', '120', 3]]),
  ]
  it('somma da lunedì a domenica e confronta con quella prima', () => {
    const recap = weekRecap(all, at(24))
    expect(recap.now).toMatchObject({ workouts: 2, sets: 3, volume: 62.5 * 8 + 105 * 5 + 110 * 3 })
    expect(recap.before).toMatchObject({ workouts: 1, sets: 2 })
  })
  it('è un miglioramento solo se supera tutto lo storico, non solo la volta prima', () => {
    expect(weekRecap(all, at(24)).better).toEqual([{ exerciseId: 'squat', name: 'Squat', from: '100', to: '110' }])
  })
})

describe('promemoria', () => {
  const reminder = { days: [1, 4], hour: 18, minute: 30 }
  it('propone solo i giorni scelti, dal prossimo', () => {
    const times = reminderTimes(reminder, at(21, 12), false)
    expect(times).toHaveLength(8)
    expect(times.slice(0, 3)).toEqual([new Date(2026, 11, 21, 18, 30), new Date(2026, 11, 24, 18, 30), new Date(2026, 11, 28, 18, 30)].map(Number))
  })
  it('salta oggi se ci si è già allenati o se l\'ora è passata', () => {
    expect(reminderTimes(reminder, at(21, 12), true)[0]).toBe(new Date(2026, 11, 24, 18, 30).getTime())
    expect(reminderTimes(reminder, at(21, 19), false)[0]).toBe(new Date(2026, 11, 24, 18, 30).getTime())
  })
  it('l\'orario resta lo stesso attraverso il cambio dell\'ora', () => {
    for (const t of reminderTimes({ days: [1, 2, 3, 4, 5, 6, 7], hour: 7, minute: 0 }, new Date(2027, 2, 20).getTime(), false)) expect(new Date(t).getHours()).toBe(7)
  })
})
