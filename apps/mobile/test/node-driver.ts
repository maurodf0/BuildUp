import { DatabaseSync } from 'node:sqlite'
import type { SqlDriver } from '../app/db/driver'

export interface TestDriver extends SqlDriver {
  /** Fa fallire la prossima transazione, prima o dopo il commit. */
  failNext?: 'before' | 'after'
  close(): void
}

export function openNode(path = ':memory:'): TestDriver {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA synchronous = FULL')
  const driver: TestDriver = {
    async query<T>(sql: string, params: (string | number | null)[] = []) {
      return db.prepare(sql).all(...params).map(row => ({ ...row })) as T[]
    },
    async transaction(statements) {
      const fail = driver.failNext
      driver.failNext = undefined
      db.exec('BEGIN')
      try {
        for (const s of statements) db.prepare(s.sql).run(...(s.params ?? []))
        if (fail === 'before') throw new Error('disco pieno')
        db.exec('COMMIT')
      }
      catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
      if (fail === 'after') throw new Error('risposta persa')
    },
    close: () => db.close(),
  }
  return driver
}
