import { and, eq } from 'drizzle-orm'
import { photo } from '../../../../db/schema.ts'
import { deleteFiles } from '../../../../services/jobs.ts'

export default clientHandler({ params: idParams }, async ({ tx, organizationId, clientId }, { params }) => {
  const [deleted] = await tx.delete(photo).where(and(eq(photo.organizationId, organizationId), eq(photo.clientId, clientId), eq(photo.id, params.id))).returning({ key: photo.storageKey })
  if (!deleted) throw notFound()
  await deleteFiles([deleted.key])
  return { ok: true }
})
