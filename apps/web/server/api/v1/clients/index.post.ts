import { z } from 'zod'
import { client } from '../../../db/schema.ts'

export default coachHandler({ body: z.object({ name: z.string().trim().min(1).max(80), goal: z.string().trim().max(500).default('') }) },
  async ({ tx, organizationId, userId }, { body }) => {
    const [created] = await tx.insert(client).values({ organizationId, coachId: userId, ...body }).returning({ id: client.id })
    return created!
  })
