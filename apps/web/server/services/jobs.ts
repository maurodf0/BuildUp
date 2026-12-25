import { PgBoss } from 'pg-boss'
import { useStorageBucket } from './storage.ts'

const DELETE_FILE = 'delete-file'
let boss: Promise<PgBoss> | undefined

export const useJobs = (): Promise<PgBoss> => boss ??= (async () => {
  const instance = new PgBoss({ connectionString: useRuntimeConfig().databaseUrl, schema: 'jobs' })
  instance.on('error', e => console.error('jobs', e.message))
  await instance.start()
  await instance.createQueue(DELETE_FILE, { retryLimit: 10, retryBackoff: true })
  await instance.work<{ key: string }>(DELETE_FILE, async ([job]) => { await useStorageBucket().remove(job!.data.key) })
  return instance
})()

/** Le foto si eliminano con nuovi tentativi: un errore dello storage non deve lasciarle in giro. */
export async function deleteFiles(keys: string[]): Promise<void> {
  if (!keys.length) return
  const jobs = await useJobs()
  await jobs.insert(DELETE_FILE, keys.map(key => ({ data: { key } })))
}
