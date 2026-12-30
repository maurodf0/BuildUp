import { estimateMinutes, newId, programContentSchema, usedExerciseIds } from '@buildup/shared'
import type { Days, Exercise, ProgramContent } from '@buildup/shared'

export interface PlanDraft { programId: string, name: string, days: Days, exercises: Exercise[] }
const draft = ref<PlanDraft | null>(null)

/** La scheda che si sta scrivendo. Si salva sul telefono a ogni modifica: chiudere l'app non la perde. */
export function usePlanDraft() {
  const { $database } = useNuxtApp()
  const store = useWorkoutStore()
  const sync = useSyncStore()
  const persist = async () => (await $database()).setMeta({ programDraft: draft.value ? JSON.stringify(draft.value) : '' })
  async function load() {
    const saved = await (await $database()).meta('programDraft')
    draft.value = saved ? JSON.parse(saved) as PlanDraft : null
  }
  async function open(next: PlanDraft) {
    draft.value = next
    await persist()
  }
  const blank = (): PlanDraft => ({ programId: newId(), name: '', days: [{ id: newId(), name: 'Giorno 1', week: 1, estimatedMinutes: 1, blocks: [] }], exercises: [] })
  const from = (programId: string, content: ProgramContent): PlanDraft => ({ programId, name: content.name, days: content.days, exercises: content.exercises })
  async function change(patch: Partial<PlanDraft>) {
    if (!draft.value) return
    draft.value = { ...draft.value, ...patch }
    await persist()
  }
  async function discard() {
    draft.value = null
    await persist()
  }
  async function save() {
    const { programId, name, days, exercises } = draft.value!
    const used = new Set(usedExerciseIds({ days }))
    const content = programContentSchema.parse({ name: name.trim(), days: days.map(d => ({ ...d, estimatedMinutes: estimateMinutes(d.blocks) })), exercises: exercises.filter(e => used.has(e.id)) })
    await (await $database()).saveProgram(programId, content, Date.now())
    await discard()
    await store.loadToday()
    sync.request()
  }
  return { draft, load, open, blank, from, change, discard, save }
}
