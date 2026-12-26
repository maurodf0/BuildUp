/** Cambia insieme al testo: resta traccia di cosa è stato accettato. */
const CONSENT_VERSION = '2026-12'

export function useConsent(kind: 'health' | 'photos' | 'import') {
  const account = useAccountStore()
  const sync = useSyncStore()
  const problem = useProblem()
  const busy = ref(false)
  const error = ref('')
  const granted = computed(() => !!account.extras?.consents.some(c => c.kind === kind))
  async function set(value: boolean): Promise<boolean> {
    busy.value = true
    error.value = ''
    try {
      await account.api.call('POST', '/api/v1/client/consents', { kind, granted: value, textVersion: CONSENT_VERSION })
      await sync.run(true)
      return true
    }
    catch (e) {
      error.value = problem(e)
      return false
    }
    finally { busy.value = false }
  }
  return { granted, busy, error, set }
}
