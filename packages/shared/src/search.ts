/** Gruppi muscolari, nell'ordine in cui si sfoglia la libreria. */
export const MUSCLES = ['petto', 'schiena', 'spalle', 'bicipiti', 'tricipiti', 'quadricipiti', 'femorali', 'glutei', 'adduttori', 'polpacci', 'addome', 'corpo intero', 'cardio']

/** Ogni parola cercata deve comparire; chi inizia con il testo viene prima. Gli accenti non contano. */
const plain = (v: string) => v.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
interface Searchable { name: string, muscle?: string | undefined, equipment?: string | undefined }
export function searchExercises<T extends Searchable>(list: T[], query: string): T[] {
  const text = plain(query.trim())
  const words = text.split(/\s+/).filter(Boolean)
  const rank = (e: T) => plain(e.name).startsWith(text) ? 0 : words.every(w => plain(e.name).includes(w)) ? 1 : 2
  return list.filter((e) => {
    const haystack = plain(`${e.name} ${e.muscle ?? ''} ${e.equipment ?? ''}`)
    return words.every(w => haystack.includes(w))
  }).map(e => [rank(e), e] as const).sort((a, b) => a[0] - b[0]).map(([, e]) => e)
}
