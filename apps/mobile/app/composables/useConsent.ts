import { CONSENT_VERSIONS } from '@buildup/shared'
import type { ConsentKind } from '@buildup/shared'

export function useConsent(kind: ConsentKind, since = CONSENT_VERSIONS[kind]) {
  const account = useAccountStore()
  const sync = useSyncStore()
  const problem = useProblem()
  const busy = ref(false)
  const error = ref('')
  const granted = computed(() => !!account.extras?.consents.some(c => c.kind === kind))
  /** Il testo più recente: serve per i dati aggiunti dopo il primo consenso. */
  const current = computed(() => !!account.extras?.consents.some(c => c.kind === kind && c.textVersion >= since))
  async function set(value: boolean): Promise<boolean> {
    busy.value = true
    error.value = ''
    try {
      await account.api.call('POST', '/api/v1/client/consents', { kind, granted: value, textVersion: CONSENT_VERSIONS[kind] + (account.solo ? '-solo' : '') })
      await sync.run(true)
      return true
    }
    catch (e) {
      error.value = problem(e)
      return false
    }
    finally { busy.value = false }
  }
  return { granted, current, busy, error, set }
}
