import type { NutritionTarget } from '@buildup/shared'
import { and, desc, eq } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { nutritionTarget } from '../db/schema.ts'

export type NutritionEntry = NutritionTarget & { since: number, until: number | null }
/** Dal più recente. Il primo è quello in vigore solo se non è stato chiuso. */
export async function nutritionOf(tx: Tx, organizationId: string, clientId: string): Promise<NutritionEntry[]> {
  const rows = await tx.select().from(nutritionTarget).where(and(eq(nutritionTarget.organizationId, organizationId), eq(nutritionTarget.clientId, clientId))).orderBy(desc(nutritionTarget.createdAt)).limit(100)
  return rows.map(r => ({ kcal: r.kcal, protein: r.protein, carbs: r.carbs, fat: r.fat, note: r.note, plan: r.plan, since: r.createdAt.getTime(), until: r.endedAt?.getTime() ?? null }))
}
