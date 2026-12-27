import { describe, expect, it } from 'vitest'
import { carbsToFill, checkQuestionSchema, checkTrends, invalidAnswers, lastChange, macroEnergy, macroShares, nutritionTargetSchema, rhythm, splitOddWeights, trainingBetween, weekly, weekStart } from '../src/index.ts'
import type { CheckRecord } from '../src/index.ts'

const at = (month: number, day: number, hour = 18) => new Date(2026, month - 1, day, hour).getTime()

describe('calorie e macronutrienti', () => {
  const g = { protein: 150, carbs: 200, fat: 70 }
  it('energia, quote che sommano a 100 e carboidrati mancanti', () => {
    expect(macroEnergy(g)).toBe(2030)
    for (const x of [g, { protein: 1, carbs: 1, fat: 1 }, { protein: 133, carbs: 87, fat: 41 }]) {
      const s = macroShares(x)
      expect(s.protein + s.carbs + s.fat).toBe(100)
    }
    expect(macroShares({ protein: 0, carbs: 0, fat: 0 })).toEqual({ protein: 0, carbs: 0, fat: 0 })
    expect(macroEnergy({ ...g, carbs: carbsToFill(2200, g) })).toBeCloseTo(2200, -1)
    expect(carbsToFill(800, { protein: 300, fat: 100 })).toBe(0)
  })
  it('rifiuta valori fuori scala', () => {
    expect(nutritionTargetSchema.safeParse({ kcal: 300, ...g }).success).toBe(false)
    expect(nutritionTargetSchema.safeParse({ kcal: 2000.5, ...g }).success).toBe(false)
  })
})

describe('andamento dei check', () => {
  const q = (id: string, kind: 'scale' | 'number' | 'yesno' | 'text', label = id) => ({ id, label, kind, required: true })
  const check = (day: number, answers: CheckRecord['answers'], label?: string): CheckRecord => ({ questions: [q('sonno', 'scale', label), { ...q('passi', 'number'), unit: 'passi' }, q('dolori', 'yesno'), q('note', 'text')], answers, submittedAt: new Date(at(11, day)).toISOString() })
  it('una serie per domanda, in ordine di tempo, con l\'ultima etichetta', () => {
    const trends = checkTrends([
      check(20, { sonno: { kind: 'scale', value: 8 }, passi: { kind: 'number', value: '9500.5' }, dolori: { kind: 'yesno', value: true }, note: { kind: 'text', value: 'x' } }, 'Come dormi'),
      check(6, { sonno: { kind: 'scale', value: 5 }, dolori: { kind: 'yesno', value: false } }),
      { ...check(27, null), submittedAt: null },
    ])
    expect(trends.map(t => [t.label, t.unit, t.points.map(p => p.value)])).toEqual([['Come dormi', '', [5, 8]], ['dolori', '', [0, 1]], ['passi', 'passi', [9500.5]]])
    expect(lastChange(trends[0]!.points)).toBe(3)
    expect(lastChange(trends[2]!.points)).toBeUndefined()
  })
  it('una domanda numerica chiede un numero', () => {
    const question = checkQuestionSchema.parse({ id: 'ore', label: 'Ore di sonno', kind: 'number', unit: 'ore', required: true })
    expect(invalidAnswers([question], { ore: { kind: 'number', value: '7.5' } })).toEqual([])
    expect(invalidAnswers([question], { ore: { kind: 'scale', value: 7 } })).toEqual(['ore'])
  })
})

describe('ritmo degli allenamenti', () => {
  // Mercoledì 28 ottobre 2026: la settimana prima finisce con il cambio dell'ora.
  const now = at(10, 28)
  it('settimane da lunedì, anche col cambio dell\'ora', () => {
    expect(new Date(weekStart(now)).getDate()).toBe(26)
    const grid = rhythm([at(10, 25), at(10, 26), at(10, 26, 20)], 2, now)
    expect(grid.map(w => w.map(d => d.count))).toEqual([[0, 0, 0, 0, 0, 0, 1], [2, 0, 0, 0, 0, 0, 0]])
    expect(grid[1]!.map(d => d.state)).toEqual(['past', 'past', 'today', 'future', 'future', 'future', 'future'])
    expect(weekly([{ at: at(10, 25, 23), value: 30 }, { at: at(10, 26, 0), value: 45 }], 3, now).map(w => w.value)).toEqual([0, 30, 45])
  })
  it('conta solo gli allenamenti conclusi nel periodo', () => {
    const s = (day: number, status = 'completed') => ({ startedAt: at(10, day), endedAt: at(10, day, 19), status, sets: [{ weightKg: '12.5', amount: 10 }, { weightKg: null, amount: 30 }] })
    expect(trainingBetween([s(1), s(8), s(9), s(10, 'active')], at(10, 1), at(10, 12))).toEqual({ workouts: 2, sets: 4, volume: 250, minutes: 120 })
  })
})

it('un peso impossibile tra pesi normali viene messo da parte, un calo vero no', () => {
  const at = (day: number, value: number) => ({ at: day * 86_400_000, value })
  const wrong = [at(1, 68), at(5, 67.8), at(9, 51), at(12, 67.9), at(15, 68)]
  expect(splitOddWeights(wrong).odd).toEqual([at(9, 51)])
  expect(splitOddWeights([at(1, 90), at(60, 85), at(120, 78), at(180, 70)]).odd).toEqual([])
  expect(splitOddWeights([at(1, 90), at(2, 60)]).odd).toEqual([])
})
