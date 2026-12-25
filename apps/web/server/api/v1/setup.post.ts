import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { client, member, organization } from '../../db/schema.ts'
import { addStarterContent } from '../../services/starter.ts'

/** Primo accesso di un coach: crea la sua organizzazione. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { body } = await readInput(event, { body: z.object({ name: z.string().trim().min(1).max(80), source: z.string().regex(/^[\w .:/+-]{1,120}$/).optional().catch(undefined) }) })
  return useDatabase().transaction(async (tx) => {
    const [trainee] = await tx.select({ id: client.id }).from(client).where(eq(client.userId, user.id))
    if (trainee) throw conflict('already_client')
    const [existing] = await tx.select().from(member).where(eq(member.userId, user.id))
    if (existing) return { id: existing.organizationId }
    const [created] = await tx.insert(organization).values({ name: body.name, source: body.source }).returning({ id: organization.id })
    await tx.insert(member).values({ organizationId: created!.id, userId: user.id, role: 'owner' })
    await addStarterContent(tx, created!.id)
    return { id: created!.id }
  })
})
