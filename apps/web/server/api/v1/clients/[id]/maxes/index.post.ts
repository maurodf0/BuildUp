import { maxInputSchema } from '@buildup/shared'
import { and, eq, inArray, isNull, or } from 'drizzle-orm'
import { z } from 'zod'
import { clientMax, exercise } from '../../../../../db/schema.ts'
import { recalculate } from '../../../../../services/maxes.ts'
import { notify } from '../../../../../services/notify.ts'

/** Il coach scrive i massimali. I carichi in percentuale della scheda in uso si aggiornano subito. */
export default coachHandler({ params: idParams, body: z.object({ maxes: z.array(maxInputSchema).min(1).max(50) }) }, async (context, { params, body }) => {
  const { tx, organizationId } = context
  await findClient(context, params.id, { active: true })
  const ids = [...new Set(body.maxes.map(m => m.exerciseId))]
  const known = await tx.select({ id: exercise.id }).from(exercise).where(and(inArray(exercise.id, ids), eq(exercise.loaded, true), or(isNull(exercise.organizationId), eq(exercise.organizationId, organizationId))))
  if (known.length !== ids.length) throw createError({ statusCode: 400, statusMessage: 'invalid_input', data: { fields: ['maxes'] } })
  await tx.insert(clientMax).values(body.maxes.map(m => ({ organizationId, clientId: params.id, ...m })))
  const done = await recalculate(tx, organizationId, params.id)
  if (done.changed) await notify(organizationId, params.id, 'program')
  return done
})
