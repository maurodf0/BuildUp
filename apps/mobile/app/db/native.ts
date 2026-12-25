import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite'
import type { SqlDriver } from './driver'

const NAME = 'buildup'

export async function openNative(): Promise<SqlDriver> {
  const sqlite = new SQLiteConnection(CapacitorSQLite)
  // Dopo un ricaricamento della WebView la connessione nativa può essere ancora aperta.
  const consistent = (await sqlite.checkConnectionsConsistency()).result
  const known = (await sqlite.isConnection(NAME, false)).result
  const db = consistent && known
    ? await sqlite.retrieveConnection(NAME, false)
    : await sqlite.createConnection(NAME, false, 'no-encryption', 1, false)
  await db.open()
  // Il commit ritorna solo quando i dati sono sul disco.
  await db.execute('PRAGMA synchronous = FULL;', false)
  return {
    async query<T>(sql: string, params: (string | number | null)[] = []) {
      return ((await db.query(sql, params)).values ?? []) as T[]
    },
    async transaction(statements) {
      await db.executeSet(statements.map(s => ({ statement: s.sql, values: s.params ?? [] })), true)
    },
  }
}
