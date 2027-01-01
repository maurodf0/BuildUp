import { eq } from 'drizzle-orm'
import { withOrganization } from '../../../db/client.ts'
import { client, exercise, lead, member, pathTemplate, program } from '../../../db/schema.ts'
import { audit, exportClient } from '../../../services/account.ts'
import { exportGroups } from '../../../services/groups.ts'
import { teamOf } from '../../../services/team.ts'
import { profileOf } from '../../../services/profile.ts'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  limit(`export:${user.id}`, 5, 3_600_000)
  const db = useDatabase()
  setResponseHeader(event, 'content-disposition', 'attachment; filename="buildup.json"')
  const account = { name: user.name, email: user.email }
  const [trainee] = await db.select().from(client).where(eq(client.userId, user.id))
  if (trainee) return { account, ...await withOrganization(db, trainee.organizationId, tx => exportClient(tx, trainee.organizationId, trainee.id)) }
  const [coach] = await db.select().from(member).where(eq(member.userId, user.id))
  if (!coach) return { account }
  // I dati dei clienti sono dello studio: li esporta il titolare.
  if (coach.role !== 'owner') return { account, role: coach.role }
  const id = coach.organizationId
  return withOrganization(db, id, async (tx) => {
    await audit(tx, id, user.id, 'account.export')
    const { organization: _, ...profile } = await profileOf(tx, id)
    const groups = await exportGroups(tx, id)
    const clients = await tx.select().from(client).where(eq(client.organizationId, id))
    return {
      account,
      profile,
      requests: await tx.select().from(lead).where(eq(lead.organizationId, id)),
      exercises: await tx.select().from(exercise).where(eq(exercise.organizationId, id)),
      programs: await tx.select({ name: program.name, clientId: program.clientId, draft: program.draft }).from(program).where(eq(program.organizationId, id)),
      paths: await tx.select({ name: pathTemplate.name, note: pathTemplate.note, weeks: pathTemplate.weeks, content: pathTemplate.content }).from(pathTemplate).where(eq(pathTemplate.organizationId, id)),
      team: await teamOf(tx, id),
      groups,
      clients: await Promise.all(clients.map(async c => ({ id: c.id, privateNote: c.privateNote, ...await exportClient(tx, id, c.id) }))),
    }
  })
})
