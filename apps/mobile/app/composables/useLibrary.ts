import type { Exercise } from '@buildup/shared'

const all = shallowRef<Exercise[]>([])
const recent = shallowRef<Exercise[]>([])
const base = shallowRef(new Map<string, Exercise>())

/** Esercizi disponibili anche senza rete: quelli già visti sul telefono, quelli del coach e la libreria di base. */
export function useLibrary() {
  const nuxt = useNuxtApp()
  const account = useAccountStore()
  async function load() {
    const { baseExercises } = await import('@buildup/shared/library')
    const basic: Exercise[] = baseExercises.map(({ loadNote, ...e }) => ({ ...e, ...(loadNote ? { loadNote } : {}) }))
    base.value = new Map(basic.map(e => [e.id, e]))
    const muscles = new Map(basic.map(e => [e.name.toLowerCase(), e.muscle]))
    const db = await nuxt.$database()
    const found = new Map<string, Exercise>()
    // A parità di nome vince quello già usato: è lì che c'è lo storico.
    for (const e of [...await db.knownExercises(), ...account.extras?.library ?? [], ...basic]) {
      const key = e.name.trim().toLowerCase()
      const muscle = e.muscle ?? muscles.get(key)
      if (!found.has(key)) found.set(key, muscle ? { ...e, muscle } : e)
    }
    all.value = [...found.values()].sort((a, b) => a.name.localeCompare(b.name))
    const ids = await db.recentExerciseIds(8)
    recent.value = ids.flatMap(id => all.value.find(e => e.id === id) ?? [])
  }
  const add = (exercise: Exercise) => { all.value = [...all.value, exercise].sort((a, b) => a.name.localeCompare(b.name)) }
  return { all, recent, base, load, add }
}
