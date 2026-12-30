import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { clientGroup, program } from '../../../../db/schema.ts'
import { findGroup } from '../../../../services/groups.ts'

const body = z.object({ name: z.string().trim().min(1).max(80), note: z.string().trim().max(2000), templateId: z.uuid().nullable() }).partial()
export default coachHandler({ params: idParams, body }, async (context, { params, body }) => {
  const { tx, organizationId } = context
  await findGroup(context, params.id)
  if (body.templateId) {
    const [template] = await tx.select({ id: program.id }).from(program).where(and(eq(program.organizationId, organizationId), eq(program.id, body.templateId), isNull(program.clientId)))
    if (!template) throw notFound()
  }
  await tx.update(clientGroup).set({ ...body, id: params.id }).where(and(eq(clientGroup.organizationId, organizationId), eq(clientGroup.id, params.id)))
  return { ok: true }
})
