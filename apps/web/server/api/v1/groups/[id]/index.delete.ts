import { and, eq } from 'drizzle-orm'
import { clientGroup } from '../../../../db/schema.ts'
import { findGroup } from '../../../../services/groups.ts'

/** Spariscono calendario e presenze. Clienti, schede e allenamenti restano. */
export default coachHandler({ params: idParams }, async (context, { params }) => {
  await findGroup(context, params.id)
  await context.tx.delete(clientGroup).where(and(eq(clientGroup.organizationId, context.organizationId), eq(clientGroup.id, params.id)))
  return { ok: true }
})
