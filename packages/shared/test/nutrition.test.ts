import { describe, expect, it } from 'vitest'
import { carbCycle, fitAverage, headline, nutritionPlanSchema, nutritionTargetSchema, supplementsFor, targetFor, weekAverage, weekdayOf } from '../src/index.ts'

const base = { kcal: 2200, protein: 140, carbs: 250, fat: 70 }
const day = (id: string, over = {}) => ({ id, name: id, ...base, ...over })
describe('alimentazione', () => {
  it('ciclizzazione: tre livelli, stessa media, proteine e grassi fermi', () => {
    const plan = carbCycle(base, ['Alti', 'Medi', 'Bassi'])
    expect(nutritionPlanSchema.safeParse(plan).success).toBe(true)
    expect(Math.abs(weekAverage(plan).kcal - 2200)).toBeLessThanOrEqual(2)
    expect(plan.days[0]!.carbs).toBeGreaterThan(plan.days[1]!.carbs)
    expect(plan.days[1]!.carbs).toBeGreaterThan(plan.days[2]!.carbs)
    expect(new Set(plan.days.map(d => `${d.protein} ${d.fat}`)).size).toBe(1)
  })
  it('la media si porta dove serve toccando solo i carboidrati', () => {
    const fitted = fitAverage(carbCycle(base, ['a', 'b', 'c']), 2000)
    expect(Math.abs(weekAverage(fitted).kcal - 2000)).toBeLessThanOrEqual(3)
    expect(fitted.days.every(d => d.protein === 140 && d.fat === 70)).toBe(true)
  })
  it('ogni giorno il suo valore', () => {
    const onOff = nutritionTargetSchema.parse({ ...base, plan: { mode: 'training', days: [day('on'), day('off', { kcal: 1900, carbs: 175 })] } })
    expect([targetFor(onOff, 0, true).kcal, targetFor(onOff, 0, false).kcal]).toEqual([2200, 1900])
    expect(weekAverage(onOff.plan!, 4).kcal).toBe(Math.round((4 * 2200 + 3 * 1900) / 7))
    const plan = carbCycle(base, ['Alti', 'Medi', 'Bassi'])
    const week = nutritionTargetSchema.parse({ ...headline({ ...plan, supplements: [] }), plan })
    expect(targetFor(week, 1, true).name).toBe('Bassi')
    expect(targetFor(nutritionTargetSchema.parse(base), 5, false)).toEqual(base)
  })
  it('rifiuta una settimana che cita una giornata inesistente e i giorni on e off incompleti', () => {
    expect(nutritionPlanSchema.safeParse({ mode: 'week', days: [day('a')], week: Array(7).fill('b') }).success).toBe(false)
    expect(nutritionPlanSchema.safeParse({ mode: 'training', days: [day('a')] }).success).toBe(false)
  })
  it('integratori del giorno, in ordine', () => {
    const s = (id: string, when: string, days: string) => ({ id, name: id, when, days })
    const plan = nutritionPlanSchema.parse({ mode: 'same', days: [day('a')], supplements: [s('sera', 'evening', 'all'), s('dopo', 'after', 'training'), s('riposo', 'wake', 'rest')] })
    expect(supplementsFor(plan, true).map(x => x.id)).toEqual(['dopo', 'sera'])
    expect(supplementsFor(plan, false).map(x => x.id)).toEqual(['riposo', 'sera'])
  })
  it('il lunedì è il primo giorno', () => expect([weekdayOf(new Date(2026, 11, 28, 12).getTime()), weekdayOf(new Date(2026, 11, 27, 12).getTime())]).toEqual([0, 6]))
})
