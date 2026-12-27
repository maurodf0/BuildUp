import { z } from 'zod'

const amounts = { kcal: z.int().min(800).max(8000), protein: z.int().min(0).max(600), carbs: z.int().min(0).max(1200), fat: z.int().min(0).max(400) }
/** Un tipo di giornata: "On", "Off", "Carboidrati alti"... */
export const dayTargetSchema = z.object({ id: z.string().min(1).max(40), name: z.string().trim().min(1).max(40), ...amounts })
export type DayTarget = z.infer<typeof dayTargetSchema>

export const MOMENTS = ['wake', 'breakfast', 'meals', 'before', 'during', 'after', 'evening', 'any'] as const
export const supplementSchema = z.object({
  id: z.string().min(1).max(40), name: z.string().trim().min(1).max(60), dose: z.string().trim().max(60).default(''),
  when: z.enum(MOMENTS), days: z.enum(['all', 'training', 'rest']), note: z.string().trim().max(200).default(''),
})
export type Supplement = z.infer<typeof supplementSchema>

/**
 * same: ogni giorno uguale (days[0]). training: days[0] nei giorni di allenamento, days[1] negli altri.
 * week: `week` dice quale giornata tocca a ognuno dei sette giorni, da lunedì.
 */
export const nutritionPlanSchema = z.object({
  mode: z.enum(['same', 'training', 'week']),
  days: z.array(dayTargetSchema).min(1).max(7),
  week: z.array(z.string()).length(7).optional(),
  /** Grammi al giorno. */
  fiber: z.int().min(0).max(150).optional(),
  /** Litri al giorno, a passi di 0,1. */
  water: z.number().min(0).max(10).multipleOf(0.1).optional(),
  supplements: z.array(supplementSchema).max(20).default([]),
}).refine(p => p.mode !== 'training' || p.days.length === 2, { path: ['days'] })
  .refine(p => p.mode !== 'week' || p.week?.every(id => p.days.some(d => d.id === id)), { path: ['week'] })
export type NutritionPlan = z.infer<typeof nutritionPlanSchema>

/** Obiettivo indicato dal coach. Non è un piano alimentare: niente pasti, alimenti o diario. */
export const nutritionTargetSchema = z.object({
  ...amounts,
  note: z.string().trim().max(500).default(''),
  /** Assente negli obiettivi semplici e in quelli creati prima. I valori qui sopra restano il riassunto, letto anche dalle app precedenti. */
  plan: nutritionPlanSchema.nullable().default(null),
})
export type NutritionTarget = z.infer<typeof nutritionTargetSchema>

export const macros = ['protein', 'carbs', 'fat'] as const
export type Macro = typeof macros[number]
/** Chilocalorie per grammo. */
export const KCAL_PER_GRAM: Record<Macro, number> = { protein: 4, carbs: 4, fat: 9 }
/** Sotto questa soglia il pannello avvisa il coach. Non blocca: la decisione non è nostra. */
export const LOW_KCAL = 1200

type Grams = Record<Macro, number>
export const macroEnergy = (g: Grams): number => macros.reduce((n, m) => n + g[m] * KCAL_PER_GRAM[m], 0)

/** Quota di energia di ogni macronutriente, in percentuali intere che sommano sempre a 100. */
export function macroShares(g: Grams): Grams {
  const total = macroEnergy(g)
  if (!total) return { protein: 0, carbs: 0, fat: 0 }
  const exact = macros.map(m => ({ m, value: g[m] * KCAL_PER_GRAM[m] / total * 100 }))
  const shares = Object.fromEntries(exact.map(x => [x.m, Math.floor(x.value)])) as Grams
  const missing = 100 - macros.reduce((n, m) => n + shares[m], 0)
  for (const { m } of exact.sort((a, b) => b.value % 1 - a.value % 1).slice(0, missing)) shares[m]++
  return shares
}
/** Grammi di carboidrati che portano i macronutrienti al totale di calorie. */
export const carbsToFill = (kcal: number, g: Pick<Grams, 'protein' | 'fat'>): number =>
  Math.max(0, Math.round((kcal - g.protein * KCAL_PER_GRAM.protein - g.fat * KCAL_PER_GRAM.fat) / KCAL_PER_GRAM.carbs))

type Numbers = Pick<DayTarget, 'kcal' | Macro>
const numbers = (d: Numbers): Numbers => ({ kcal: d.kcal, protein: d.protein, carbs: d.carbs, fat: d.fat })
/** 0 = lunedì, nel fuso di chi guarda. */
export const weekdayOf = (at: number): number => (new Date(at).getDay() + 6) % 7

/** Che cosa vale in un giorno preciso. */
export function targetFor(target: NutritionTarget, weekday: number, training: boolean): Numbers & { name?: string } {
  const { plan } = target
  if (!plan || plan.mode === 'same') return numbers(target)
  const day = plan.mode === 'training' ? plan.days[training ? 0 : 1] : plan.days.find(d => d.id === plan.week?.[weekday])
  return day ? { ...numbers(day), name: day.name } : numbers(target)
}
/** Media sui sette giorni. Con i giorni on e off dipende da quante volte ci si allena. */
export function weekAverage(plan: Pick<NutritionPlan, 'mode' | 'days' | 'week'>, trainings = 3): Numbers {
  const days = Array.from({ length: 7 }, (_, i) => plan.mode === 'week' ? plan.days.find(d => d.id === plan.week?.[i]) : plan.mode === 'training' ? plan.days[i < trainings ? 0 : 1] : plan.days[0]).filter(d => !!d)
  const mean = (k: keyof Numbers) => Math.round(days.reduce((n, d) => n + d[k], 0) / Math.max(1, days.length))
  return { kcal: mean('kcal'), protein: mean('protein'), carbs: mean('carbs'), fat: mean('fat') }
}
/** I valori riassuntivi salvati accanto al piano: giorno on, oppure media della settimana. */
export const headline = (plan: NutritionPlan): Numbers => plan.mode === 'week' ? weekAverage(plan) : numbers(plan.days[0]!)

/** Sposta tutte le giornate della stessa quantità, solo con i carboidrati, finché la media torna quella voluta. */
export function fitAverage<T extends Pick<NutritionPlan, 'mode' | 'days' | 'week'>>(plan: T, kcal: number, trainings = 3): T {
  const step = Math.round((kcal - weekAverage(plan, trainings).kcal) / KCAL_PER_GRAM.carbs)
  return { ...plan, days: plan.days.map((d) => { const carbs = Math.max(0, d.carbs + step); return { ...d, carbs, kcal: Math.max(800, d.kcal + (carbs - d.carbs) * KCAL_PER_GRAM.carbs) } }) }
}
/** Punto di partenza per ciclizzare i carboidrati: proteine e grassi fermi, media della settimana invariata. */
export function carbCycle(base: Numbers, names: [high: string, medium: string, low: string]): Pick<NutritionPlan, 'mode' | 'days' | 'week'> & { mode: 'week' } {
  const days = ([['alti', 1.4], ['medi', 1], ['bassi', 0.55]] as const).map(([id, factor], i) => {
    const carbs = Math.round(base.carbs * factor)
    return { id, name: names[i]!, protein: base.protein, fat: base.fat, carbs, kcal: Math.min(8000, Math.max(800, base.kcal + (carbs - base.carbs) * KCAL_PER_GRAM.carbs)) }
  })
  return fitAverage({ mode: 'week' as const, days, week: ['alti', 'bassi', 'medi', 'alti', 'bassi', 'medi', 'bassi'] }, base.kcal)
}
/** Integratori di oggi, nell'ordine della giornata. */
export const supplementsFor = (plan: NutritionPlan | null, training: boolean): Supplement[] =>
  (plan?.supplements ?? []).filter(s => s.days === 'all' || (s.days === 'training') === training).sort((a, b) => MOMENTS.indexOf(a.when) - MOMENTS.indexOf(b.when))
