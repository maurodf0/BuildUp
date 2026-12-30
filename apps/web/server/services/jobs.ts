import { and, eq, isNotNull } from 'drizzle-orm'
import { PgBoss } from 'pg-boss'
import { exercise, formVideo } from '../db/schema.ts'
import { deliver } from './notify.ts'
import type { NoticeJob } from './notify.ts'
import { useStorageBucket } from './storage.ts'

const DELETE_FILE = 'delete-file'
const DROP_UNUSED_VIDEO = 'drop-unused-video'
let boss: Promise<PgBoss> | undefined

export const useJobs = (): Promise<PgBoss> => boss ??= (async () => {
  const instance = new PgBoss({ connectionString: useRuntimeConfig().databaseUrl, schema: 'jobs' })
  instance.on('error', e => console.error('jobs', e.message))
  await instance.start()
  await instance.createQueue(DELETE_FILE, { retryLimit: 10, retryBackoff: true })
  await instance.work<{ key: string }>(DELETE_FILE, async ([job]) => { await useStorageBucket().remove(job!.data.key) })
  await instance.createQueue(DROP_UNUSED_VIDEO, { retryLimit: 10, retryBackoff: true })
  await instance.work<{ key: string }>(DROP_UNUSED_VIDEO, async ([job]) => {
    const { key } = job!.data
    const [used] = await useDatabase().select({ id: exercise.id }).from(exercise).where(eq(exercise.videoKey, key))
    const [sent] = await useDatabase().select({ id: formVideo.id }).from(formVideo).where(and(eq(formVideo.storageKey, key), isNotNull(formVideo.uploadedAt)))
    if (used || sent) return
    await useDatabase().delete(formVideo).where(eq(formVideo.storageKey, key))
    await useStorageBucket().remove(key)
  })
  await instance.createQueue('notify', { retryLimit: 5, retryBackoff: true })
  await instance.work<NoticeJob>('notify', async ([job]) => { await deliver(job!.data) })
  return instance
})()

/** Le foto si eliminano con nuovi tentativi: un errore dello storage non deve lasciarle in giro. */
export async function deleteFiles(keys: string[]): Promise<void> {
  if (!keys.length) return
  const jobs = await useJobs()
  await jobs.insert(DELETE_FILE, keys.map(key => ({ data: { key } })))
}

/** Un video caricato ma mai confermato o salvato in un esercizio sparisce dopo un giorno. */
export async function dropIfUnused(key: string): Promise<void> {
  await (await useJobs()).send(DROP_UNUSED_VIDEO, { key }, { startAfter: 86_400 })
}
