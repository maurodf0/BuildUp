import { and, desc, eq, isNotNull } from 'drizzle-orm'
import type { Tx } from '../db/client.ts'
import { formVideo } from '../db/schema.ts'
import { useStorageBucket } from './storage.ts'

export async function formVideosOf(tx: Tx, organizationId: string, clientId: string) {
  const rows = await tx.select().from(formVideo).where(and(eq(formVideo.organizationId, organizationId), eq(formVideo.clientId, clientId), isNotNull(formVideo.uploadedAt))).orderBy(desc(formVideo.createdAt)).limit(50)
  if (!rows.length) return []
  const bucket = useStorageBucket()
  return Promise.all(rows.map(async v => ({ id: v.id, exerciseId: v.exerciseId, exerciseName: v.exerciseName, note: v.note, createdAt: v.createdAt, reply: v.reply, moments: v.moments, repliedAt: v.repliedAt, url: await bucket.downloadUrl(v.storageKey) })))
}
