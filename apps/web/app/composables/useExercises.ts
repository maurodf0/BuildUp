export interface LibraryExercise {
  id: string
  name: string
  muscle: string
  equipment: string
  measure: 'reps' | 'seconds'
  loaded: boolean
  step: string
  loadNote: 'each' | null
  videoUrl: string | null
  own: boolean
  videoOwn: boolean
}
export const MUSCLES = ['petto', 'schiena', 'spalle', 'bicipiti', 'tricipiti', 'quadricipiti', 'femorali', 'glutei', 'adduttori', 'polpacci', 'addome', 'corpo intero', 'cardio']
export const EQUIPMENT = ['bilanciere', 'manubri', 'macchina', 'cavi', 'multipower', 'kettlebell', 'corpo libero', 'attrezzi vari']

export function useExercises() {
  const { data, error, refresh, status } = useFetch<LibraryExercise[]>('/api/v1/exercises', { key: 'exercises', default: () => [] })
  const byId = computed(() => new Map(data.value.map(e => [e.id, e])))
  return { exercises: data, byId, error, refresh, status }
}
/** Ogni parola cercata deve comparire; chi inizia con il testo viene prima. Gli accenti non contano. */
const plain = (v: string) => v.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
export function searchExercises(list: LibraryExercise[], query: string): LibraryExercise[] {
  const text = plain(query.trim())
  const words = text.split(/\s+/).filter(Boolean)
  const rank = (e: LibraryExercise) => plain(e.name).startsWith(text) ? 0 : words.every(w => plain(e.name).includes(w)) ? 1 : 2
  return list.filter((e) => {
    const haystack = plain(`${e.name} ${e.muscle} ${e.equipment}`)
    return words.every(w => haystack.includes(w))
  }).map(e => [rank(e), e] as const).sort((a, b) => a[0] - b[0]).map(([, e]) => e)
}
