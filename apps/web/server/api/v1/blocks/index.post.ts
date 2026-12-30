import { blockSchema } from '@buildup/shared'
import { and, eq, inArray, isNull, or } from 'drizzle-orm'
import { z } from 'zod'
import { exercise, savedBlock } from '../../../db/schema.ts'

/** Un pezzo di scheda da riusare. I carichi non si salvano: ogni cliente ha i suoi. */
export default coachHandler({ body: z.object({ name: z.string().trim().min(1).max(80), blocks: z.array(blockSchema).min(1).max(20) }) }, async ({ tx, organizationId }, { body }) => {
  const blocks = body.blocks.map(b => ({ ...b, slots: b.slots.map(({ load: _, ...s }) => s) }))
  const used = [...new Set(blocks.flatMap(b => b.slots).flatMap(s => [s.exerciseId, ...s.alternatives]))]
  const known = await tx.select({ id: exercise.id }).from(exercise).where(and(inArray(exercise.id, used), or(isNull(exercise.organizationId), eq(exercise.organizationId, organizationId))))
  if (known.length !== used.length) throw createError({ statusCode: 400, statusMessage: 'invalid_input', data: { fields: ['blocks'] } })
  const [created] = await tx.insert(savedBlock).values({ organizationId, name: body.name, blocks }).returning({ id: savedBlock.id })
  return created!
})
