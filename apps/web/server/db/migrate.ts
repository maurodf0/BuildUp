import { fileURLToPath } from 'node:url'
import { sql } from 'drizzle-orm'
import { migrate } from 'drizzle-orm/node-postgres/migrator'
import { createDatabase } from './client.ts'
import { baseExercises } from '@buildup/shared/library'
import { exercise } from './schema.ts'

/** Applica le migrazioni e aggiorna la libreria di base. Si può rieseguire senza effetti. */
export async function migrateDatabase(url: string): Promise<void> {
  const db = createDatabase(url)
  try {
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('./migrations', import.meta.url)) })
    await db.insert(exercise).values(baseExercises).onConflictDoUpdate({
      target: exercise.id,
      set: { name: sql`excluded.name`, muscle: sql`excluded.muscle`, equipment: sql`excluded.equipment`, measure: sql`excluded.measure`, loaded: sql`excluded.loaded`, step: sql`excluded.step`, loadNote: sql`excluded.load_note` },
    })
  }
  finally {
    await db.pool.end()
  }
}
