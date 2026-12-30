import { eq } from 'drizzle-orm'
import { client, member, organization } from '../../db/schema.ts'

/** Primo accesso di chi si allena senza coach: uno spazio con dentro solo questa persona. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  limit(`solo:${user.id}`, 10, 60_000)
  return useDatabase().transaction(async (tx) => {
    const [coach] = await tx.select({ id: member.userId }).from(member).where(eq(member.userId, user.id))
    if (coach) throw conflict('already_coach')
    const [existing] = await tx.select({ id: client.id }).from(client).where(eq(client.userId, user.id))
    if (existing) return existing
    const [created] = await tx.insert(organization).values({ name: user.name, kind: 'solo' }).returning({ id: organization.id })
    const [person] = await tx.insert(client).values({ organizationId: created!.id, coachId: user.id, userId: user.id, name: user.name }).returning({ id: client.id })
    return person!
  })
})
