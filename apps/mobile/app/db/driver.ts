export type SqlValue = string | number | null
export interface Statement { sql: string, params?: SqlValue[] }

export interface SqlDriver {
  query<T>(sql: string, params?: SqlValue[]): Promise<T[]>
  /** Tutto o niente: al ritorno i dati sono sul disco. */
  transaction(statements: Statement[]): Promise<void>
}

/** Una scrittura alla volta: due transazioni sovrapposte sulla stessa connessione fallirebbero. */
export function serialized(driver: SqlDriver): SqlDriver {
  let tail: Promise<unknown> = Promise.resolve()
  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    const run = tail.then(job)
    tail = run.catch(() => undefined)
    return run
  }
  return {
    query: (sql, params) => enqueue(() => driver.query(sql, params)),
    transaction: statements => enqueue(() => driver.transaction(statements)),
  }
}
