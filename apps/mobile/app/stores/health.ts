import { prepareHealthImport } from '@buildup/shared'
import type { HealthStatus } from '~/utils/health'

const EVERY = 6 * 3_600_000
/** Un orologio può consegnare i dati in ritardo: si rilegge sempre l'ultima settimana. */
const OVERLAP = 7 * 86_400_000

/** Porta sul server peso e attività di Health Connect. La prima volta tutto lo storico permesso, poi solo le novità. */
export const useHealthStore = defineStore('health', () => {
  const nuxt = useNuxtApp()
  const account = useAccountStore()
  const status = ref<HealthStatus | null>(null)
  const readAt = ref<number | null>(null)
  const running = ref(false)
  const error = ref<'network' | 'health' | ''>('')
  const consented = computed(() => !!account.extras?.consents.some(c => c.kind === 'import'))
  const linked = computed(() => !!status.value && (status.value.weight || status.value.sessions))

  async function load() {
    if (!hasHealth()) return
    status.value = await HealthHistory.status().catch(() => {
      error.value = 'health'
      return null
    })
    readAt.value = Number(await (await nuxt.$database()).meta('healthReadAt')) || null
  }
  async function pull(force = false) {
    if (running.value || !hasHealth() || account.mode !== 'account' || account.expired || !consented.value) return
    running.value = true
    error.value = ''
    try {
      await load()
      if (!linked.value) return
      const db = await nuxt.$database()
      const scope = `${status.value!.weight}-${status.value!.sessions}-${status.value!.history}`
      // Un permesso concesso dopo, per esempio sullo storico, richiede di rileggere da capo.
      const known = await db.meta('healthScope') === scope ? readAt.value : null
      const now = Date.now()
      if (!force && known && now - known < EVERY) return
      const batches = prepareHealthImport(await HealthHistory.read({ from: known ? known - OVERLAP : 0 }).catch(() => {
        error.value = 'health'
        return { weights: [], sessions: [] }
      }))
      if (error.value) return
      for (const batch of batches) await account.api.call('POST', '/api/v1/client/health', batch)
      // Solo ora: se un blocco si perde, la prossima volta si ricomincia, e il server ignora i doppioni.
      await db.setMeta({ healthReadAt: String(now), healthScope: scope })
      readAt.value = now
      if (batches.length) await useSyncStore().run(true)
    }
    catch { error.value ||= 'network' }
    finally { running.value = false }
  }
  async function connect() {
    error.value = ''
    try { status.value = await HealthHistory.connect() }
    catch { error.value = 'health' }
    await pull(true)
  }
  /** Ritira il consenso ed elimina ciò che era importato, in un'unica richiesta. I permessi di Android si tolgono da Health Connect. */
  async function forget() {
    await account.api.call('DELETE', '/api/v1/client/health')
    await (await nuxt.$database()).setMeta({ healthReadAt: '', healthScope: '' })
    readAt.value = null
    await useSyncStore().run(true)
  }
  return { status, readAt, running, error, linked, load, pull, connect, forget }
})
