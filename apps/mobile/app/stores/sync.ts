import { synchronize } from '~/db/sync'
import type { Conflict, SyncCounts } from '~/db/repository'

const SETTLE = 400
const RETRY_CHECK = 5000

/** Invia la coda appena può: dopo ogni salvataggio, al ritorno della rete, al ritorno in primo piano. */
export const useSyncStore = defineStore('sync', () => {
  const nuxt = useNuxtApp()
  const counts = ref<SyncCounts>({ pending: 0, conflicts: 0, rejected: 0 })
  const running = ref(false)
  const syncedAt = ref<number | null>(null)
  const conflicts = shallowRef<Conflict[]>([])
  let current: Promise<void> | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let again = false

  async function load() {
    const db = await nuxt.$database()
    counts.value = await db.counts()
    conflicts.value = counts.value.conflicts ? await db.conflicts() : []
    syncedAt.value = Number(await db.meta('syncedAt')) || null
  }
  async function pass(force: boolean) {
    const account = useAccountStore()
    if (account.mode !== 'account' || account.expired) return load()
    running.value = true
    try {
      await useHabitsStore().push().catch(() => undefined)
      const end = await synchronize(await nuxt.$database(), account.api, { now: Date.now, force })
      if (end === 'signed-out') account.expired = true
      await load()
      if (end === 'synced') {
        await account.loadExtras()
        await useHabitsStore().settle()
        await useWorkoutStore().refresh()
        void usePush().start().catch(() => undefined)
        void useHealthStore().pull()
      }
      else if (end === 'waiting') schedule(RETRY_CHECK)
    }
    finally { running.value = false }
  }
  /** Una sincronizzazione alla volta: chi arriva durante un giro ne ottiene un altro subito dopo. */
  function run(force = false): Promise<void> {
    clearTimeout(timer)
    if (current) {
      again = true
      return current
    }
    return current = pass(force).catch(() => undefined).finally(() => {
      current = undefined
      if (again) {
        again = false
        schedule(SETTLE)
      }
    })
  }
  function schedule(delay: number) {
    clearTimeout(timer)
    timer = setTimeout(() => void run(), delay)
  }
  function request() {
    void load().catch(() => undefined)
    schedule(SETTLE)
  }
  async function resolve(conflict: Conflict, keep: 'mine' | 'theirs') {
    await (await nuxt.$database()).resolveConflict(conflict, keep, Date.now())
    await load()
    await useWorkoutStore().refresh()
    void run(true)
  }
  async function retryRejected() {
    await (await nuxt.$database()).retryRejected()
    await run(true)
  }
  return { counts, running, syncedAt, conflicts, load, run, request, resolve, retryRejected }
})
