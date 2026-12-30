import type { Days } from '@buildup/shared'
import { ApiError } from '~/db/sync'

const DELAY = 700
/**
 * La bozza di una scheda sul telefono del coach. Si salva da sola sul server, come nel pannello.
 * Se nel frattempo è stata cambiata altrove non si sovrascrive nulla: si propone di ricaricarla.
 */
export function useCoachPlan(id: string) {
  const call = useCoachApi()
  const problem = useProblem()
  const program = shallowRef<CoachProgram>()
  const exercises = shallowRef<CoachExercise[]>([])
  const days = shallowRef<Days>([])
  const state = ref<'loading' | 'saved' | 'waiting' | 'saving' | 'error' | 'conflict' | 'failed'>('loading')
  const error = ref('')
  let rev = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let running: Promise<void> | undefined

  async function load() {
    state.value = 'loading'
    error.value = ''
    try {
      const [found, library] = await Promise.all([call<CoachProgram>('GET', `programs/${id}`), call<(CoachExercise & { loadNote?: string | null, videoUrl?: string | null })[]>('GET', 'exercises')])
      program.value = found
      exercises.value = library.map(({ id, name, muscle, measure, loaded, step }) => ({ id, name, muscle, measure, loaded, step }))
      days.value = found.draft.days
      rev = found.draftRev
      state.value = 'saved'
    }
    catch (e) {
      state.value = 'failed'
      error.value = problem(e)
    }
  }
  async function save() {
    const sending = days.value
    state.value = 'saving'
    error.value = ''
    try {
      ({ rev } = await call<{ rev: number }>('PUT', `programs/${id}/draft`, { baseRev: rev, draft: { name: program.value!.name, days: sending }, endsOn: program.value!.endsOn }))
      // Se intanto si è toccato altro, resta da salvare.
      if (sending === days.value) state.value = 'saved'
      else await save()
    }
    catch (e) {
      state.value = e instanceof ApiError && e.code === 'draft_changed' ? 'conflict' : 'error'
      error.value = problem(e)
    }
  }
  function flush(): Promise<void> {
    clearTimeout(timer)
    if (running) return running.then(flush)
    if (state.value !== 'waiting' && state.value !== 'error') return Promise.resolve()
    return running = save().finally(() => { running = undefined })
  }
  function change(next: Days) {
    days.value = next
    if (state.value === 'conflict' || state.value === 'saving') return
    state.value = 'waiting'
    clearTimeout(timer)
    timer = setTimeout(() => void flush(), DELAY)
  }
  async function publish(): Promise<boolean> {
    await flush()
    if (state.value !== 'saved') return false
    try {
      await call('POST', `programs/${id}/publish`)
      program.value = { ...program.value!, publishedRev: rev }
      return true
    }
    catch (e) {
      error.value = problem(e)
      return false
    }
  }
  const live = computed(() => state.value === 'saved' && program.value?.publishedRev === rev)
  const unsaved = computed(() => ['waiting', 'saving', 'error', 'conflict'].includes(state.value))
  return { program, exercises, days, state, error, load, change, flush, publish, live, unsaved }
}
