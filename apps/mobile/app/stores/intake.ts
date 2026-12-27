import { supplementsFor, targetFor, weekdayOf } from '@buildup/shared'

interface Saved { day: string, training?: boolean, taken: string[] }
/** Che giornata è oggi per l'alimentazione, e cosa ho già preso. Resta sul telefono: il coach non lo vede. */
export const useIntakeStore = defineStore('intake', () => {
  const nuxt = useNuxtApp()
  const account = useAccountStore()
  const workout = useWorkoutStore()
  const saved = ref<Saved>({ day: isoDay(), taken: [] })
  const trained = ref(false)
  const today = ref(isoDay())

  async function load() {
    const db = await nuxt.$database()
    const midnight = new Date().setHours(0, 0, 0, 0)
    today.value = isoDay()
    trained.value = (await db.completedAt(midnight)).length > 0
    const found = JSON.parse(await db.meta('intake') ?? 'null') as Saved | null
    saved.value = found?.day === today.value ? found : { day: today.value, taken: [] }
  }
  const save = async (change: Partial<Saved>) => {
    saved.value = { ...saved.value, ...change }
    await (await nuxt.$database()).setMeta({ intake: JSON.stringify(saved.value) })
  }
  const target = computed(() => account.extras?.nutrition ?? null)
  const plan = computed(() => target.value?.plan ?? null)
  /** Un allenamento registrato vale più della scelta fatta al mattino. */
  const training = computed(() => trained.value || !!workout.today?.active || !!saved.value.training)
  const locked = computed(() => trained.value || !!workout.today?.active)
  const forDay = (weekday: number) => target.value && targetFor(target.value, weekday, training.value)
  const now = computed(() => forDay(weekdayOf(new Date(`${today.value}T12:00`).getTime())))
  const supplements = computed(() => supplementsFor(plan.value, training.value))
  const toggle = (id: string) => save({ taken: saved.value.taken.includes(id) ? saved.value.taken.filter(x => x !== id) : [...saved.value.taken, id] })
  return { load, target, plan, training, locked, forDay, now, supplements, taken: computed(() => saved.value.taken), toggle, setTraining: (v: boolean) => save({ training: v }) }
})
