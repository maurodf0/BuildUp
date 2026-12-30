import { requestSchema, sourceSchema } from '@buildup/shared'
import { z } from 'zod'
import { lead } from '../../../db/schema.ts'

/** Richiesta aggiunta a mano: una telefonata, un incontro in palestra. */
export default coachHandler({ owner: true, body: requestSchema.and(z.object({ source: sourceSchema.default('diretto') })) }, async ({ tx, organizationId }, { body }) => {
  const [created] = await tx.insert(lead).values({ organizationId, ...body }).returning({ id: lead.id })
  return created!
})
