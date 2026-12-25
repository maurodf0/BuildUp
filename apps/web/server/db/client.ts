import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-postgres'
import pg from 'pg'
import * as schema from './schema.ts'

export function createDatabase(url: string) {
  const pool = new pg.Pool({ connectionString: url, max: 10 })
  return Object.assign(drizzle(pool, { schema }), { pool })
}
export type Database = ReturnType<typeof createDatabase>
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0]

/**
 * Unico modo per toccare i dati di dominio. Oltre ai filtri nelle query, PostgreSQL applica la Row Level Security:
 * il ruolo buildup_app vede solo le righe dell'organizzazione impostata per questa transazione.
 */
export function withOrganization<T>(db: Database, organizationId: string, job: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.organization_id', ${organizationId}, true)`)
    await tx.execute(sql`set local role buildup_app`)
    return job(tx)
  })
}
