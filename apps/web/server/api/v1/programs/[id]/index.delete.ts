import { and, eq } from 'drizzle-orm'
import { program } from '../../../../db/schema.ts'

export default coachHandler({ params: idParams }, async ({ tx, organizationId }, { params }) => {
  const deleted = await tx.delete(program).where(and(eq(program.organizationId, organizationId), eq(program.id, params.id))).returning({ id: program.id })
  if (!deleted.length) throw notFound()
  return { ok: true }
})
