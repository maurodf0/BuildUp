import { ApiError } from '~/db/sync'
import type { Api } from '~/db/sync'

/** Il server gratuito si addormenta e impiega circa un minuto a ripartire. */
const TIMEOUT = 75_000
/** Il token viaggia solo nell'intestazione, mai nell'indirizzo. */
export function createApi(options: { url: () => string, token: () => string | null, onToken: (token: string) => void }): Api {
  return {
    async call<T>(method: string, path: string, body?: unknown): Promise<T> {
      const token = options.token()
      const response = await fetch(options.url() + path, {
        method, credentials: 'omit', signal: AbortSignal.timeout(TIMEOUT), body: body === undefined ? undefined : JSON.stringify(body),
        headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      }).catch(() => { throw new ApiError(0, 'network') })
      const renewed = response.headers.get('set-auth-token')
      if (renewed) options.onToken(renewed)
      const data = await response.json().catch(() => null) as { statusMessage?: string, code?: string } | null
      if (!response.ok) throw new ApiError(response.status, data?.statusMessage ?? data?.code?.toLowerCase() ?? 'unknown')
      return data as T
    },
  }
}
