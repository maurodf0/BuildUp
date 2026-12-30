import { newId } from './ids.ts'
import type { Block, DaySnapshot, Exercise, Slot } from './program.ts'

/** Allenamento libero: non nasce da una scheda. Si riconosce perché al posto della versione porta il proprio id. */
export const isFree = (session: { id: string, programVersionId: string }): boolean => session.id === session.programVersionId

/** Un posto deciso da chi si allena: nessun obiettivo da rispettare, solo valori di partenza. */
export const addedBlock = (exercise: Exercise): Block => ({
  id: newId(), restSeconds: 90,
  slots: [{ id: newId(), exerciseId: exercise.id, sets: 3, target: exercise.measure === 'seconds' ? { min: 30, max: 30 } : { min: 8, max: 10 }, alternatives: [], added: true }],
})
export const freeSnapshot = (name: string, exercises: Exercise[]): DaySnapshot => ({
  day: { id: newId(), name, week: 1, estimatedMinutes: Math.max(1, exercises.length * 8), blocks: exercises.map(addedBlock) },
  exercises,
})

const change = (snapshot: DaySnapshot, slotId: string, edit: (slot: Slot) => Slot | null): DaySnapshot => ({
  ...snapshot,
  day: {
    ...snapshot.day,
    blocks: snapshot.day.blocks.map(b => ({ ...b, slots: b.slots.flatMap(s => s.id === slotId ? edit(s) ?? [] : [s]) })).filter(b => b.slots.length),
  },
})

/** Ripetere la stessa aggiunta non la raddoppia. */
export const withExercise = (snapshot: DaySnapshot, block: Block, exercise: Exercise): DaySnapshot => snapshot.day.blocks.some(b => b.id === block.id)
  ? snapshot
  : {
      day: { ...snapshot.day, blocks: [...snapshot.day.blocks, { ...block, slots: block.slots.map(s => ({ ...s, added: true as const })) }] },
      exercises: snapshot.exercises.some(e => e.id === exercise.id) ? snapshot.exercises : [...snapshot.exercises, exercise],
    }

/**
 * Serie in più, o di nuovo in meno. Mai sotto quelle previste dalla scheda, mai sotto quelle già registrate.
 * Fanno eccezione un test, che finisce quando non si sale più, e un blocco a tempo, che finisce quando ci si ferma.
 */
export function withSets(snapshot: DaySnapshot, slotId: string, sets: number, logged: number): DaySnapshot {
  const timer = snapshot.day.blocks.find(b => b.slots.some(s => s.id === slotId))?.timer
  return change(snapshot, slotId, (slot) => {
    // Tentativi e giri di un amrap non hanno un numero dovuto: quanti sono, sono.
    const planned = slot.added || slot.test || timer?.kind === 'amrap' ? undefined : slot.planned ?? slot.sets
    const count = Math.min(20, Math.max(sets, timer ? 1 : planned ?? 1, logged))
    return { ...slot, sets: count, ...(planned === undefined ? {} : { planned }) }
  })
}

/** Si toglie solo ciò che è stato aggiunto, e l'allenamento non resta mai vuoto. */
export const canRemove = (snapshot: DaySnapshot, slotId: string): boolean => {
  const slots = snapshot.day.blocks.flatMap(b => b.slots)
  return slots.length > 1 && !!slots.find(s => s.id === slotId)?.added
}
export const withoutSlot = (snapshot: DaySnapshot, slotId: string): DaySnapshot => canRemove(snapshot, slotId) ? change(snapshot, slotId, () => null) : snapshot

/** Serie che la scheda chiedeva davvero: ciò che si aggiunge da sé non è mai "mancante". */
export const plannedSets = (slot: Slot): number => slot.added ? 0 : slot.planned ?? slot.sets
