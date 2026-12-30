import { eq } from 'drizzle-orm'
import { client, member, organization } from '../../db/schema.ts'
import { hasMail } from '../../services/mail.ts'
import { hasStorage } from '../../services/storage.ts'

/** Dice all'interfaccia chi è entrato. */
export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const db = useDatabase()
  const [coach] = await db.select({ organization, role: member.role }).from(member).innerJoin(organization, eq(organization.id, member.organizationId)).where(eq(member.userId, user.id))
  const [trainee] = await db.select({ id: client.id, name: client.name, kind: organization.kind }).from(client).innerJoin(organization, eq(organization.id, client.organizationId)).where(eq(client.userId, user.id))
  return {
    user: { id: user.id, name: user.name, email: user.email, emailVerified: user.emailVerified || !hasMail() },
    coach: coach
      ? { name: coach.organization.name, writable: isWritable(coach.organization), trialEndsAt: coach.organization.trialEndsAt, subscriptionStatus: coach.organization.subscriptionStatus, canUpload: hasStorage(), canBrand: canUseStudio(coach.organization), role: coach.role, colleagues: await db.$count(member, eq(member.organizationId, coach.organization.id)) - 1, plan: coach.organization.plan, studioAvailable: !!useRuntimeConfig().stripe.studioPriceId }
      : null,
    client: trainee ? { id: trainee.id, name: trainee.name, solo: trainee.kind === 'solo' } : null,
  }
})
