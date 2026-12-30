import { searchExercises } from '@buildup/shared'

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
export { MUSCLES } from '@buildup/shared'
export const EQUIPMENT = ['bilanciere', 'manubri', 'macchina', 'cavi', 'multipower', 'kettlebell', 'corpo libero', 'attrezzi vari']

export function useExercises() {
  const { data, error, refresh, status } = useFetch<LibraryExercise[]>('/api/v1/exercises', { key: 'exercises', default: () => [] })
  const byId = computed(() => new Map(data.value.map(e => [e.id, e])))
  return { exercises: data, byId, error, refresh, status }
}
export { searchExercises }
