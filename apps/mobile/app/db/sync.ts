import { syncResponseSchema } from '@buildup/shared'
import { remoteStateSchema } from './remote'
import type { Repository } from './repository'

export interface Api { call<T = unknown>(method: string, path: string, body?: unknown): Promise<T> }
export class ApiError extends Error {
  /** status 0: nessuna risposta. La rete manca o si è interrotta: non si sa se il server ha ricevuto. */
  constructor(readonly status: number, readonly code: string) { super(code) }
}
export type SyncEnd = 'synced' | 'waiting' | 'signed-out'
const BATCH = 50
const MAX_WAIT = 15 * 60_000

/** 2 s, 4 s, 8 s… fino a 15 minuti, con uno scarto casuale perché i telefoni non riprovino tutti insieme. */
export const backoff = (attempts: number, random = Math.random()): number => Math.round(Math.min(MAX_WAIT, 2000 * 2 ** attempts) * (0.75 + random / 2))

/**
 * Invia la coda e poi scarica lo stato. Un'operazione lascia la coda solo dopo la conferma del server:
 * se la risposta si perde viene rimandata uguale, e il server la riconosce da `opId`.
 */
export async function synchronize(repo: Repository, api: Api, options: { now: () => number, force?: boolean }): Promise<SyncEnd> {
  for (;;) {
    const batch = await repo.nextOperations(BATCH)
    const [head] = batch
    if (!head) break
    if (!options.force && head.nextAttemptAt > options.now()) return 'waiting'
    try {
      const { results } = syncResponseSchema.parse(await api.call('POST', '/api/v1/client/sync', { operations: batch.map(b => b.operation) }))
      const sent = new Set(batch.map(b => b.opId))
      const known = results.filter(r => sent.has(r.opId))
      if (!known.length) throw new ApiError(502, 'bad_response')
      await repo.settle(known)
    }
    catch (e) {
      if (e instanceof ApiError && e.status === 401) return 'signed-out'
      // Un invio forzato segue un fatto nuovo (rete tornata, app riaperta): i tentativi falliti senza rete non devono allungare l'attesa.
      const failed = options.force ? 0 : head.attempts
      await repo.postpone(head.seq, options.now() + backoff(failed), failed + 1)
      return 'waiting'
    }
  }
  try {
    await repo.merge(remoteStateSchema.parse(await api.call('GET', '/api/v1/client/state')))
    return 'synced'
  }
  catch (e) {
    return e instanceof ApiError && e.status === 401 ? 'signed-out' : 'waiting'
  }
}
