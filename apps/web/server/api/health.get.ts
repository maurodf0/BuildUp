import { sql } from 'drizzle-orm'

/** Per il controllo del fornitore: risponde solo se risponde anche il database. */
export default defineEventHandler(async () => {
  await useDatabase().execute(sql`select 1`).catch(() => { throw createError({ statusCode: 503, statusMessage: 'database_unavailable' }) })
  return { ok: true }
})
