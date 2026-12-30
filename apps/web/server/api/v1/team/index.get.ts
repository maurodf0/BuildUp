import { and, asc, eq, gt } from 'drizzle-orm'
import { coachInvite } from '../../../db/schema.ts'
import { teamOf } from '../../../services/team.ts'

export default coachHandler({ owner: true }, async ({ tx, organizationId }) => ({
  members: await teamOf(tx, organizationId),
  invites: await tx.select({ id: coachInvite.id, name: coachInvite.name, expiresAt: coachInvite.expiresAt }).from(coachInvite)
    .where(and(eq(coachInvite.organizationId, organizationId), gt(coachInvite.expiresAt, new Date()))).orderBy(asc(coachInvite.createdAt)),
}))
