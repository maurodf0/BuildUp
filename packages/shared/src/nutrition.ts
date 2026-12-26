import { z } from 'zod'

/** Obiettivo giornaliero indicato dal coach. Non è un piano alimentare: niente pasti, alimenti o diario. */
export const nutritionTargetSchema = z.object({
  kcal: z.int().min(800).max(8000),
  protein: z.int().min(0).max(600),
  carbs: z.int().min(0).max(1200),
  fat: z.int().min(0).max(400),
  note: z.string().trim().max(500).default(''),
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
