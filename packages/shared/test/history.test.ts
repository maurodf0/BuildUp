import { describe, expect, it } from 'vitest'
import { compareWithLast, setGroups } from '../src/index.ts'

const set = (weightKg: string | null, amount: number, exerciseId = 'a') => ({ id: `${Math.random()}`, slotId: 's', exerciseId, setIndex: 0, weightKg, amount, performedAt: 0, rev: 1 })
describe('storico leggibile', () => {
  it('raccoglie le serie uguali vicine', () => {
    expect(setGroups([set('38', 10), set('40', 10), set('40', 10), set('38', 10)])).toEqual([{ weightKg: '38', amounts: [10] }, { weightKg: '40', amounts: [10, 10] }, { weightKg: '38', amounts: [10] }])
  })
  it('confronta con l\'ultima volta in cui l\'esercizio è stato fatto', () => {
    const sessions = [
      { startedAt: 4, sets: [set('52.5', 6), set('50', 8)] }, { startedAt: 3, sets: [set('10', 10, 'b')] },
      { startedAt: 2, sets: [set('50', 6)] }, { startedAt: 1, sets: [set('50', 8)] },
    ]
    expect(compareWithLast(sessions, 4, 'a')).toEqual({ kind: 'weight', change: 2.5, at: 2 })
    expect(compareWithLast(sessions, 2, 'a')).toEqual({ kind: 'amount', change: -2, at: 1 })
    expect(compareWithLast(sessions, 1, 'a')).toEqual({ kind: 'first', change: 0 })
    expect(compareWithLast(sessions, 3, 'a')).toBeUndefined()
  })
})
