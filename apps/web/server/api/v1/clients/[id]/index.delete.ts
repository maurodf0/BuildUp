import { and, eq } from 'drizzle-orm'
import { client, formVideo, photo } from '../../../../db/schema.ts'
import { audit } from '../../../../services/account.ts'
import { deleteFiles } from '../../../../services/jobs.ts'

export default coachHandler({ owner: true, params: idParams, always: true }, async (context, { params }) => {
  const { tx, organizationId, userId } = context
  await findClient(context, params.id)
  const photos = await tx.select({ key: photo.storageKey }).from(photo).where(and(eq(photo.organizationId, organizationId), eq(photo.clientId, params.id)))
  const videos = await tx.select({ key: formVideo.storageKey }).from(formVideo).where(and(eq(formVideo.organizationId, organizationId), eq(formVideo.clientId, params.id)))
  await tx.delete(client).where(and(eq(client.organizationId, organizationId), eq(client.id, params.id)))
  await audit(tx, organizationId, userId, 'client.delete', params.id)
  await deleteFiles([...photos, ...videos].map(p => p.key))
  return { ok: true }
})
