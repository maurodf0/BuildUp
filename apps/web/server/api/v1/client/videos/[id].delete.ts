import { and, eq } from 'drizzle-orm'
import { formVideo } from '../../../../db/schema.ts'
import { deleteFiles } from '../../../../services/jobs.ts'

export default clientHandler({ params: idParams }, async ({ tx, organizationId, clientId }, { params }) => {
  const [deleted] = await tx.delete(formVideo).where(and(eq(formVideo.organizationId, organizationId), eq(formVideo.clientId, clientId), eq(formVideo.id, params.id))).returning({ key: formVideo.storageKey })
  if (!deleted) throw notFound()
  await deleteFiles([deleted.key])
  return { ok: true }
})
