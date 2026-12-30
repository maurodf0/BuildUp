import { EATEN_CONSENT, HABITS, HABITS_CONSENT, lastDays } from '@buildup/shared'
import type { Daily, Habit } from '@buildup/shared'

type Pending = Record<string, number>
/** Le voci che si scrivono a mano: le abitudini e il totale delle calorie mangiate. */
type Written = Habit | 'eaten'
const key = (day: string, kind: Written) => `${day} ${kind}`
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
    ...Object.entries(pending.value).map(([k, value]) => { const [day, kind] = k.split(' ') as [string, Written]; return { day, kind, value } }),
  ])
  const valueOf = (h: Written) => daily.value.find(d => d.day === today.value && d.kind === h)?.value ?? null
  const days = (h: Written, n = 14) => lastDays(daily.value, h, n, today.value)
  const items = computed(() => HABITS.map(h => ({ habit: h, value: valueOf(h), goal: goals.value[h] })))
  const consented = computed(() => !!account.extras?.consents.some(c => c.kind === 'health' && c.textVersion >= HABITS_CONSENT))

  /** Le calorie sono arrivate dopo: servono il consenso che le nomina. */
  const eatenConsented = computed(() => !!account.extras?.consents.some(c => c.kind === 'health' && c.textVersion >= EATEN_CONSENT))
  const eaten = computed(() => valueOf('eaten'))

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
  async function set(h: Written, value: number) {
    today.value = isoDay()
    pending.value = { ...pending.value, [key(today.value, h)]: Math.max(0, Math.round(value)) }
    await store()
    useSyncStore().request()
  }
  async function push() {
    const items = Object.entries(pending.value).map(([k, value]) => { const [day, kind] = k.split(' '); return { day, kind, value } }).filter(i => i.kind !== 'eaten' || eatenConsented.value)
    if (items.length && consented.value) await account.api.call('PUT', '/api/v1/client/daily', { items: items.slice(0, 200) })
  }
  return { today, goals, daily, items, days, eaten, consented, eatenConsented, load, settle, set, push, waiting: computed(() => Object.keys(pending.value).length) }
})
