import { habitGoalsSchema, limitsSchema, personSchema, phasePlanSchema } from '@buildup/shared'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { client } from '../../../../db/schema.ts'
import { giveClient } from '../../../../services/team.ts'

const body = z.object({ name: z.string().trim().min(1).max(80), goal: z.string().trim().max(500), privateNote: z.string().max(10_000), archived: z.boolean(),
  phone: z.string().trim().regex(/^(?:\+?[\d ().-]{6,30})?$/), tags: z.array(z.string().trim().toLowerCase().min(1).max(30)).max(10), renewsOn: z.iso.date().nullable(), habits: habitGoalsSchema.nullable(),
  person: personSchema, limits: limitsSchema, phases: phasePlanSchema.nullable(), freeWorkouts: z.boolean(), weeklyWorkouts: z.int().min(1).max(7).nullable(), coachId: z.string().min(1).max(64) }).partial()
export default coachHandler({ params: idParams, body }, async (context, { params, body: { archived, coachId, ...changes } }) => {
  const found = await findClient(context, params.id)
  if (coachId) await giveClient(context, params.id, coachId)
  await context.tx.update(client).set({ ...changes, ...(changes.habits === undefined ? {} : { habitsSince: changes.habits ? found.habitsSince ?? new Date() : null }), ...(archived === undefined ? {} : { archivedAt: archived ? new Date() : null }), id: params.id })
    .where(and(eq(client.organizationId, context.organizationId), eq(client.id, params.id)))
  return { ok: true }
})
