import { CONSENT_VERSIONS, HABITS, lastDays } from '@buildup/shared'
import type { Daily, Habit } from '@buildup/shared'

type Pending = Record<string, number>
const key = (day: string, kind: Habit) => `${day} ${kind}`
/** Passi, sonno e acqua. Ogni tocco va prima sul telefono e parte appena c'è rete: il valore è il totale del giorno, quindi rimandarlo non somma nulla. */
export const useHabitsStore = defineStore('habits', () => {
  const nuxt = useNuxtApp()
  const account = useAccountStore()
  const pending = ref<Pending>({})
  const today = ref(isoDay())
  const goals = computed(() => {
    const own = account.extras?.habits
    // L'acqua può essere già indicata insieme alle calorie: non si chiede due volte al coach.
    const water = account.extras?.nutrition?.plan?.water
    return { steps: own?.steps ?? null, sleep: own?.sleep ?? null, water: own?.water ?? (water ? Math.round(water * 1000) : null) }
  })
  const daily = computed<Daily[]>(() => [
    ...(account.extras?.daily ?? []).filter(d => pending.value[`${d.day} ${d.kind}`] === undefined),
    ...Object.entries(pending.value).map(([k, value]) => { const [day, kind] = k.split(' ') as [string, Habit]; return { day, kind, value } }),
  ])
  const valueOf = (h: Habit) => daily.value.find(d => d.day === today.value && d.kind === h)?.value ?? null
  const days = (h: Habit, n = 14) => lastDays(daily.value, h, n, today.value)
  const items = computed(() => HABITS.map(h => ({ habit: h, value: valueOf(h), goal: goals.value[h] })))
  const consented = computed(() => !!account.extras?.consents.some(c => c.kind === 'health' && c.textVersion >= CONSENT_VERSIONS.health))

  const store = async () => (await nuxt.$database()).setMeta({ daily: JSON.stringify(pending.value) })
  async function load() {
    today.value = isoDay()
    pending.value = JSON.parse(await (await nuxt.$database()).meta('daily') ?? '{}') as Pending
  }
  /** Dopo una sincronizzazione: ciò che il server ha già si può dimenticare. */
  async function settle() {
    await load()
    const known = new Map(account.extras?.daily.map(d => [`${d.day} ${d.kind}`, d.value]))
    const left = Object.fromEntries(Object.entries(pending.value).filter(([k, v]) => known.get(k) !== v))
    if (Object.keys(left).length === Object.keys(pending.value).length) return
    pending.value = left
    await store()
  }
  async function set(h: Habit, value: number) {
    today.value = isoDay()
    pending.value = { ...pending.value, [key(today.value, h)]: Math.max(0, Math.round(value)) }
    await store()
    useSyncStore().request()
  }
  async function push() {
    const items = Object.entries(pending.value).map(([k, value]) => { const [day, kind] = k.split(' '); return { day, kind, value } })
    if (items.length && consented.value) await account.api.call('PUT', '/api/v1/client/daily', { items: items.slice(0, 200) })
  }
  return { today, goals, daily, items, days, consented, load, settle, set, push, waiting: computed(() => Object.keys(pending.value).length) }
})
