import sqlite3InitModule from '@sqlite.org/sqlite-wasm'
import type { SqlValue, Statement } from './driver'

export type WorkerRequest = { id: number } & ({ kind: 'query', sql: string, params: SqlValue[] } | { kind: 'transaction', statements: Statement[] })
export type WorkerResponse = { id: number, rows?: unknown[], error?: string }

/** Solo per sviluppo e test: sul telefono si usa SQLite nativo. */
const ready = (async () => {
  const sqlite3 = await sqlite3InitModule()
  const pool = await sqlite3.installOpfsSAHPoolVfs({ name: 'buildup' })
  const db = new pool.OpfsSAHPoolDb('/buildup.db')
  db.exec('PRAGMA synchronous = FULL')
  return db
})()

self.onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  const reply = (r: Omit<WorkerResponse, 'id'>) => self.postMessage({ id: data.id, ...r })
  try {
    const db = await ready
    if (data.kind === 'query') {
      reply({ rows: db.exec({ sql: data.sql, bind: data.params, rowMode: 'object', returnValue: 'resultRows' }) })
    }
    else {
      db.transaction(() => {
        for (const s of data.statements) db.exec({ sql: s.sql, bind: s.params?.length ? s.params : undefined })
      })
      reply({})
    }
  }
  catch (e) {
    reply({ error: e instanceof Error ? e.message : String(e) })
  }
}
