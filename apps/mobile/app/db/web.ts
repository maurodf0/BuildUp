import type { SqlDriver, SqlValue, Statement } from './driver'
import type { WorkerRequest, WorkerResponse } from './web.worker'

type Call = { kind: 'query', sql: string, params: SqlValue[] } | { kind: 'transaction', statements: Statement[] }

export function openWeb(): SqlDriver {
  const worker = new Worker(new URL('./web.worker.ts', import.meta.url), { type: 'module' })
  const waiting = new Map<number, { resolve: (rows: unknown[]) => void, reject: (e: Error) => void }>()
  let lastId = 0
  worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
    const call = waiting.get(data.id)
    waiting.delete(data.id)
    if (data.error !== undefined) call?.reject(new Error(data.error))
    else call?.resolve(data.rows ?? [])
  }
  worker.onerror = (e) => {
    for (const call of waiting.values()) call.reject(new Error(e.message))
    waiting.clear()
  }
  const send = (call: Call) => new Promise<unknown[]>((resolve, reject) => {
    const id = ++lastId
    waiting.set(id, { resolve, reject })
    worker.postMessage({ id, ...call } satisfies WorkerRequest)
  })
  return {
    query: async <T>(sql: string, params: SqlValue[] = []) => await send({ kind: 'query', sql, params }) as T[],
    transaction: async (statements) => { await send({ kind: 'transaction', statements }) },
  }
}
