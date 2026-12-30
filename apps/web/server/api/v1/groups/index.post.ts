import { z } from 'zod'
import { clientGroup } from '../../../db/schema.ts'

export default coachHandler({ body: z.object({ name: z.string().trim().min(1).max(80) }) }, async ({ tx, organizationId, userId }, { body }) => {
  const [created] = await tx.insert(clientGroup).values({ organizationId, coachId: userId, name: body.name }).returning({ id: clientGroup.id })
  return created!
})
