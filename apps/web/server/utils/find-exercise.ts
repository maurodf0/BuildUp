import { and, eq, isNull, or } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { exercise } from '../db/schema.ts'

/** Un esercizio di base o dello studio. Quelli di un altro studio non esistono. */
export async function findExercise(tx: Tx, organizationId: string, id: string) {
  const [found] = await tx.select().from(exercise).where(and(eq(exercise.id, id), or(isNull(exercise.organizationId), eq(exercise.organizationId, organizationId))))
  if (!found) throw createError({ statusCode: 422, statusMessage: 'unknown_exercise' })
  return found
}
