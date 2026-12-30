import type { Days, Limits, Person, VolumeGoals } from '@buildup/shared'

export interface EditorState { name: string, endsOn: string | null, days: Days, volume?: VolumeGoals }
export interface LastResult { startedAt: number, sets: { weightKg: string | null, amount: number }[] }
export interface ProgramData {
  id: string
  name: string
  clientId: string | null
  clientName: string | null
  draft: { name: string, days: Days, volume?: VolumeGoals }
  draftRev: number
  publishedRev: number | null
  endsOn: string | null
  last: Record<string, LastResult>
  /** Massimali del cliente, per esercizio. Vuoto nei modelli. */
  maxes: Record<string, string>
  person: Person | null
  limits: Limits | null
}
export type SaveState = 'saved' | 'saving' | 'offline' | 'error' | 'conflict'
const HISTORY = 200

/** Confronto indipendente dall'ordine delle chiavi: PostgreSQL le riordina. */
const canonical = (value: unknown): string => JSON.stringify(value, (_, v: unknown) =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v)

/** Stato dell'editor: ogni modifica è uno stato intero e immutabile, quindi annullare è sempre esatto. */
export function useProgramEditor(program: ProgramData) {
  const state = shallowRef<EditorState>({ name: program.draft.name, endsOn: program.endsOn, days: program.draft.days, volume: program.draft.volume })
  const past = shallowRef<EditorState[]>([])
  const future = shallowRef<EditorState[]>([])
  const save = ref<SaveState>('saved')
  const rev = ref(program.draftRev)
  const publishedRev = ref(program.publishedRev)
  let saved = state.value
  let running: Promise<void> | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let closed = false

  function set(next: EditorState) {
    state.value = next
    if (save.value === 'conflict') return
    save.value = 'saving'
    clearTimeout(timer)
    timer = setTimeout(() => void flush(), 700)
  }
  function commit(patch: Partial<EditorState>) {
    const next = { ...state.value, ...patch }
    if (JSON.stringify(next) === JSON.stringify(state.value)) return
    past.value = [...past.value.slice(-HISTORY), state.value]
    future.value = []
    set(next)
  }
  function undo() {
    const previous = past.value.at(-1)
    if (!previous) return
    past.value = past.value.slice(0, -1)
    future.value = [state.value, ...future.value]
    set(previous)
  }
  function redo() {
    const [next, ...rest] = future.value
    if (!next) return
    future.value = rest
    past.value = [...past.value, state.value]
    set(next)
  }

  const path = `/api/v1/programs/${program.id}` as string
  async function run() {
    for (let failures = 0; saved !== state.value && !closed;) {
      const sending = state.value
      const draft = { name: sending.name.trim() || program.name, days: sending.days, volume: sending.volume }
      if (!failures) save.value = 'saving'
      try {
        rev.value = (await $fetch<{ rev: number }>(`${path}/draft`, { method: 'PUT', retry: 0, body: { baseRev: rev.value, draft, endsOn: sending.endsOn } })).rev
        saved = sending
        failures = 0
      }
      catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        if (code === 409) {
          // Forse è il nostro stesso salvataggio, arrivato al server senza che tornasse la risposta.
          const now = await $fetch<ProgramData>(path).catch(() => undefined)
          if (now && canonical({ d: now.draft.days, v: now.draft.volume, n: now.draft.name, e: now.endsOn }) === canonical({ d: draft.days, v: draft.volume, n: draft.name, e: sending.endsOn })) {
            rev.value = now.draftRev
            saved = sending
            continue
          }
          if (now) { save.value = 'conflict'; return }
        }
        else if (code && code >= 400 && code < 500 && code !== 429) { save.value = 'error'; return }
        save.value = 'offline'
        await new Promise(r => setTimeout(r, Math.min(15_000, 1000 * 2 ** failures++)))
      }
    }
    if (saved === state.value) save.value = 'saved'
  }
  function flush(): Promise<void> {
    clearTimeout(timer)
    if (save.value === 'conflict') return Promise.resolve()
    return running ??= run().finally(() => { running = undefined })
  }
  const isDirty = () => saved !== state.value
  async function publish() {
    await flush()
    if (isDirty()) return false
    publishedRev.value = (await $fetch<{ rev: number }>(`${path}/publish`, { method: 'POST' })).rev
    return true
  }
  const close = () => { closed = true; clearTimeout(timer) }
  return { state, save, rev, publishedRev, commit, undo, redo, flush, publish, isDirty, close, canUndo: computed(() => past.value.length > 0), canRedo: computed(() => future.value.length > 0) }
}
