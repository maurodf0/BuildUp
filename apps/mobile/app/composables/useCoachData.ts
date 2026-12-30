import { ApiError } from '~/db/sync'

/**
 * Dati letti dal server per la parte coach. Restano solo in memoria: sul telefono non si scrive nulla dei clienti.
 * Senza rete si continua a vedere l'ultima lettura, con l'ora in cui è stata fatta.
 */
const cache = shallowReactive(new Map<string, { data: unknown, at: number }>())
export const forgetCoachData = () => cache.clear()

export function useCoachApi() {
  const account = useAccountStore()
  return async <T>(method: string, path: string, body?: unknown): Promise<T> => {
    try { return await account.api.call<T>(method, `/api/v1/${path}`, body) }
    catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        account.expired = true
        await navigateTo('/accesso', { replace: true })
      }
      throw e
    }
  }
}

export function useCoachData<T>(path: string) {
  const call = useCoachApi()
  const problem = useProblem()
  const error = ref('')
  const loading = ref(false)
  async function refresh() {
    if (loading.value) return
    loading.value = true
    try {
      cache.set(path, { data: await call<T>('GET', path), at: Date.now() })
      error.value = ''
    }
    catch (e) { error.value = problem(e) }
    finally { loading.value = false }
  }
  /** Una modifica: se riesce si rilegge, altrimenti resta il messaggio e nulla cambia. */
  async function act(method: string, target: string, body?: unknown): Promise<boolean> {
    try { await call(method, target, body) }
    catch (e) {
      error.value = problem(e)
      return false
    }
    await refresh()
    return true
  }
  const seen = () => { if (document.visibilityState === 'visible') void refresh() }
  onMounted(() => {
    void refresh()
    document.addEventListener('visibilitychange', seen)
    window.addEventListener('online', seen)
  })
  onBeforeUnmount(() => {
    document.removeEventListener('visibilitychange', seen)
    window.removeEventListener('online', seen)
  })
  return reactive({ data: computed(() => cache.get(path)?.data as T | undefined), at: computed(() => cache.get(path)?.at), error, loading, refresh, act })
}
export type CoachSource = Pick<ReturnType<typeof useCoachData>, 'at' | 'error' | 'loading' | 'refresh'> & { data: unknown }
