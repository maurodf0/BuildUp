import { CONSENT_VERSIONS, DAILY_IMPORT_CONSENT, prepareHealthImport } from '@buildup/shared'
import type { DuringWorkout, HealthStatus } from '~/utils/health'

const EVERY = 6 * 3_600_000
/** Un orologio può consegnare i dati in ritardo: si rilegge sempre l'ultima settimana. */
const OVERLAP = 7 * 86_400_000

/** Porta sul server peso, attività, passi, sonno e calorie di Health Connect. La prima volta tutto lo storico permesso, poi solo le novità. */
export const useHealthStore = defineStore('health', () => {
  const nuxt = useNuxtApp()
  const account = useAccountStore()
  const status = ref<HealthStatus | null>(null)
  const readAt = ref<number | null>(null)
  const running = ref(false)
  const error = ref<'network' | 'health' | ''>('')
  const consented = computed(() => !!account.extras?.consents.some(c => c.kind === 'import'))
  /** Passi, sonno e calorie partono solo con il consenso al testo che li nomina. */
  const widened = computed(() => !!account.extras?.consents.some(c => c.kind === 'import' && c.textVersion >= DAILY_IMPORT_CONSENT))
  /** Il battito si legge solo con il testo che lo nomina. */
  const heartAllowed = computed(() => !!account.extras?.consents.some(c => c.kind === 'import' && c.textVersion >= CONSENT_VERSIONS.import))
  const linked = computed(() => !!status.value && (status.value.weight || status.value.sessions || status.value.steps || status.value.sleep || status.value.burned || status.value.eaten))
  /** Collegato prima che esistessero passi, sonno e calorie. */
  const partial = computed(() => linked.value && !(status.value!.steps && status.value!.sleep && status.value!.burned && status.value!.eaten && status.value!.heart !== false))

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
      const s = status.value!
      const scope = [s.weight, s.sessions, s.history, s.steps, s.sleep, s.burned, s.eaten, widened.value].join('-')
      // Un permesso concesso dopo, per esempio sullo storico, richiede di rileggere da capo.
      const known = await db.meta('healthScope') === scope ? readAt.value : null
      const now = Date.now()
      if (!force && known && now - known < EVERY) return
      const batches = prepareHealthImport(await HealthHistory.read({ from: known ? known - OVERLAP : 0 }).catch(() => {
        error.value = 'health'
        return { weights: [], sessions: [] }
      }))
      if (error.value) return
      for (const batch of batches) await account.api.call('POST', '/api/v1/client/health', widened.value ? batch : { ...batch, daily: [] })
      // Solo ora: se un blocco si perde, la prossima volta si ricomincia, e il server ignora i doppioni.
      await db.setMeta({ healthReadAt: String(now), healthScope: scope })
      readAt.value = now
      if (batches.length) await useSyncStore().run(true)
    }
    catch { error.value ||= 'network' }
    finally { running.value = false }
  }
  /** Per il riepilogo: si rilegge ogni volta e non si salva né si invia nulla. Niente dati non è un errore. */
  async function during(from: number, to: number): Promise<DuringWorkout | undefined> {
    if (!hasHealth() || !consented.value) return
    if (!status.value) await load()
    if (!linked.value) return
    return HealthHistory.during({ from, to, heart: heartAllowed.value }).catch(() => undefined)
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
  return { status, readAt, running, error, linked, partial, consented, load, pull, during, connect, forget }
})
